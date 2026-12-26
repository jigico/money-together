/** 카드 결제 문자·앱 알림 해석. 확실하지 않으면 등록하지 않고 review로 넘긴다. */
export type CardMessage =
    | { kind: 'ping' | 'ignore' }
    | { kind: 'approve' | 'cancel'; amount: number; payee: string; date: string }
    | { kind: 'review'; amount: number | null; payee: string | null; date: string | null }

/** 단축어·앱의 연결 확인 요청에 쓰는 문구 */
export const PING_TEXT = '연결 확인'

const ISSUER = '신한|KB|국민|삼성|현대|롯데|우리|하나|농협|NH|BC|비씨|씨티|카카오|토스|케이|IBK|기업'
/** 카드 이름: '신한카드', 'KB국민체크', '삼성1*2*', '우리(1234)' */
const CARD = new RegExp(`(?:${ISSUER})(?:[가-힣A-Z*]{0,6}?(?:카드|체크|법인|가족|뱅크|페이머니)|\\s*\\(?[\\d*]{4})`)
/** 카드 주인: '홍*동', '홍길*님', '홍길동 님' */
const HOLDER = /(?<![가-힣])[가-힣]\*{1,2}[가-힣]|[가-힣]{2}\*\s?님|\*{2,}\s?님|^[가-힣]{2,4}\s?님(?=[.,\s]|$)/m
const AMOUNT = /(\d{1,3}(?:,\d{3})+|\d+)\s*원/g
const PLAN = /\(?\s*(?:일시불|(?:할부\s*)?\d{1,2}\s*개월)(?:\s*무이자)?\s*\)?/g
const DATE_TIME = /(?<!\d)(?:\d{4}[/.-])?(?:(\d{1,2})[/.-](\d{1,2})|(\d{2})(\d{2}))\s+\d{1,2}:\d{2}(?::\d{2})?/
const FOREIGN = /해외|(?:USD|JPY|EUR|CNY|GBP|\$|¥|€)\s*\d|\d\s*\(?(?:USD|JPY|EUR|CNY|GBP|US\$|달러|엔|유로|위안)/i
const NOT_PAYMENT = /인증\s*번호|\(광고\)|거절|한도\s*초과|잔액\s*부족|결제\s*실패|결제\s*예정|결제하실|출금\s*예정|결제일(?!시)|청구\s*금액|청구서|명세서|입금|주문\s*완료/
const PROMOTION = /적립|캐시백|혜택|이벤트|할인/
/** 카드 앱이 승인으로 알려도 지출이 아닌 것 */
const TRANSFER = /^(?:계좌\s*이체|이체|송금|충전|환전.*)$/
const LABEL = /^(?:승인|취소|결제|사용|이용|완료|정상|내역|안내|금액|일시|시각|시간|가맹점명?|고객명|사용처|체크카드출금)+$/

const toKst = (now: Date) => new Date(now.getTime() + 9 * 3600_000)

/** 월/일을 한국 시간 기준 가장 가까운 과거 날짜로 바꾼다 */
function toDate(month: number, day: number, now: Date): string | null {
    const tomorrow = new Date(toKst(now).getTime() + 24 * 3600_000)
    for (const year of [tomorrow.getUTCFullYear(), tomorrow.getUTCFullYear() - 1]) {
        const date = new Date(Date.UTC(year, month - 1, day))
        if (date.getUTCMonth() === month - 1 && date.getUTCDate() === day && date <= tomorrow) {
            return date.toISOString().slice(0, 10)
        }
    }
    return null
}

/**
 * 카드사마다 사용처의 위치가 다르므로(롯데는 맨 앞, 하나는 중간, 우리는 맨 뒤)
 * 카드·이름·금액·일시를 지우고 남은 문구가 하나일 때만 사용처로 본다.
 */
function findPayee(body: string): string | null {
    const candidates = body
        .replace(/\[[^\]\n]*(?:카드|승인|취소|체크|KB)[^\]\n]*\]/g, '\n')
        .replace(DATE_TIME, '\n')
        .replace(AMOUNT, '\n')
        .replace(PLAN, '\n')
        .split(/\n|[|⎸]|\s[·-]\s/)
        .filter((part) => !CARD.test(part) && !HOLDER.test(part.trim()))
        .map((part) => {
            const words = part.trim().split(/\s+/)
            const isLabel = (word: string) => {
                const bare = word.replace(/^[-/,.:()]+|[-/,.:()]+$/g, '')
                return !bare || LABEL.test(bare)
            }
            while (words.length && isLabel(words[0])) words.shift()
            while (words.length && isLabel(words[words.length - 1])) words.pop()
            // 'SK통신료(44434)'의 번호는 바뀔 수 있어, 같은 사용처로 묶이도록 뺀다
            return words.join(' ').replace(/^[-/,.:]+|[-/,.:(]+$/g, '').replace(/\s*\(\d{4,}\)$/, '')
        })
        .filter((part) => /[가-힣A-Za-z]/.test(part))
    return candidates.length === 1 ? candidates[0] : null
}

export function parseCardMessage(raw: string, now = new Date()): CardMessage {
    const text = raw.replace(/\[Web발신\]/g, '').replace(/\r\n?/g, '\n').replace(/[^\S\n]/g, ' ').trim()
    if (text === PING_TEXT) return { kind: 'ping' }

    const body = text
        // 누적·잔액 금액을 결제 금액으로 읽지 않도록 잘라낸다
        .replace(/(?:총?누적|누계|잔액(?!\s*부족)|잔여\s*한도|이용\s*가능)\s*(?:금액)?[ :-]*\n?[^\n]*/g, '')
        .replace(/승인\s*번호[ :]*\d+|채널 추가하고[^\n]*/g, '')
        // KB국민은행 체크카드 문자는 금액에 '원'이 없다
        .replace(/(체크카드출금\s*[\d,]+)(?![\d,]|\s*원)/, '$1원')
        // 삼성카드 자동결제 문자는 '승인'과 시각 없이 접수일만 온다. 시각은 쓰지 않으므로 00:00으로 채운다
        .replace(/자동결제\s*(\d{1,2}\/\d{1,2})\s*접수/, '승인 $1 00:00')
    const payee = findPayee(body)
    // 사용처 이름에 든 단어로 종류를 잘못 판단하지 않게 한다
    const notice = payee ? body.replace(payee, '') : body

    const amounts = [...notice.matchAll(AMOUNT)].map((m) => Number(m[1].replace(/,/g, '')))
    const foreign = FOREIGN.test(notice)
    const dateTime = DATE_TIME.exec(notice)
    const approved = /승인|일시불|\d개월|체크카드출금/.test(notice)
    const card = CARD.test(notice)
    const holder = HOLDER.test(notice)

    if (
        NOT_PAYMENT.test(notice) ||
        (!amounts.length && !foreign) ||
        // KB국민카드처럼 '승인'이라는 말 없이 카드·이름·일시만 오는 문자도 결제다
        !(approved || /결제|사용|취소/.test(notice) || (card && holder && dateTime)) ||
        (PROMOTION.test(notice) && !approved && !dateTime) ||
        (payee && TRANSFER.test(payee))
    ) {
        return { kind: 'ignore' }
    }

    // 현대카드 문자나 KB Pay 알림처럼 일시가 없으면 받은 날로 본다
    const date = dateTime
        ? toDate(Number(dateTime[1] ?? dateTime[3]), Number(dateTime[2] ?? dateTime[4]), now)
        : toKst(now).toISOString().slice(0, 10)
    const amount = amounts.length === 1 && !foreign ? amounts[0] : null
    if (!amount || !payee || !date || !(approved || card || holder)) return { kind: 'review', amount, payee, date }
    return { kind: /취소/.test(notice) ? 'cancel' : 'approve', amount, payee, date }
}
