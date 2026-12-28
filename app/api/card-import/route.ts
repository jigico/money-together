import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { parseCardMessage, PING_TEXT } from '@/lib/card-message'

// 휴대폰(단축어·Android 앱)이 로그인 없이 호출한다. 권한은 본문의 토큰으로만 확인한다.
// 요청 본문에 결제 내용과 토큰이 있으므로 로그에 남기지 않는다.

const MAX_BODY = 8_000
const MAX_TEXT = 1_000

const RESULTS: Record<string, [status: number, message: string]> = {
    connected: [200, '연결됐어요. 문자 없이 보낸 시험이라 지출은 등록하지 않았어요'],
    registered: [200, '지출로 등록했어요'],
    canceled: [200, '취소 금액을 마이너스로 등록했어요'],
    duplicate: [200, '이미 처리한 결제예요'],
    review: [200, '가계부에서 확인이 필요해요'],
    ignored: [200, '결제 내용이 아니라서 넘어갔어요'],
    invalid_request: [400, '요청 형식이 올바르지 않아요'],
    missing_text: [400, 'text 항목이 없어요. 문자 내용을 보내도록 text를 추가해 주세요'],
    invalid_token: [401, '연결 토큰이 올바르지 않아요. 가계부에서 다시 발급해 주세요'],
    rate_limited: [429, '짧은 시간에 너무 많이 보냈어요'],
}

function reply(result: string) {
    const [status, message] = RESULTS[result] ?? [500, '처리하지 못했어요']
    return NextResponse.json({ result, message }, { status })
}

export async function POST(request: Request) {
    const body = await request.text()
    if (body.length > MAX_BODY) return reply('invalid_request')

    let input: { token?: unknown; source?: unknown; title?: unknown; text?: unknown } | null
    try {
        input = JSON.parse(body)
    } catch {
        return reply('invalid_request')
    }
    const { token, source, title, text } = input ?? {}
    // 토큰만 보내면 연결은 되지만 결제가 등록되지 않으므로 바로 알려준다
    if (typeof token === 'string' && text == null) return reply('missing_text')
    if (typeof token !== 'string' || typeof text !== 'string' || text.length > MAX_TEXT) return reply('invalid_request')
    if (!/^mt_[0-9a-f]{64}$/.test(token.trim())) return reply('invalid_token')

    // 단축어 편집 화면에서 실행 버튼으로 시험하면 문자 없이 빈 내용이 온다
    let parsed = parseCardMessage(text.trim() || PING_TEXT)
    let fullText = text
    // Android 앱은 알림 제목을 따로 보낸다. 제목에 금액이나 사용처가 있는 앱이 있어, 본문만으로 못 읽을 때만 합친다
    if (typeof title === 'string' && title.trim() && (parsed.kind === 'ignore' || parsed.kind === 'review')) {
        fullText = `${title.trim()}\n${text}`
        parsed = parseCardMessage(fullText)
    }
    if (parsed.kind === 'ignore') return reply('ignored')
    const payment = 'amount' in parsed ? parsed : null

    const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } }
    )
    const { data, error } = await supabase.rpc('import_card_message', {
        p_token: token.trim(),
        p_kind: parsed.kind,
        p_source: typeof source === 'string' ? source : '',
        p_text: fullText,
        p_amount: payment?.amount ?? null,
        p_payee: payment?.payee ?? null,
        p_used_on: payment?.date ?? null,
    })
    if (error) {
        console.error('import_card_message failed:', error.code)
        return reply('error')
    }
    return reply(data)
}
