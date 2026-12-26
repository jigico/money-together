import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { CopyRow } from "./copy-row"

/** 아이폰 화면에서 눌러야 하는 이름 */
function Tap({ children }: { children: ReactNode }) {
    return <b className="rounded-md bg-gray-100 px-1.5 py-0.5 font-semibold text-gray-900">{children}</b>
}

function Step({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">{title}</h2>
            <Card className="bg-white rounded-2xl p-5 shadow-sm border-0">
                <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed text-gray-700">{children}</ol>
            </Card>
        </section>
    )
}

function Help({ title, children }: { title: string; children: ReactNode }) {
    return (
        <details className="border-t border-gray-100 py-4 first:border-t-0 first:pt-0 last:pb-0">
            <summary className="cursor-pointer text-sm font-semibold text-gray-900">{title}</summary>
            <div className="mt-2 space-y-2 text-sm leading-relaxed text-gray-700">{children}</div>
        </details>
    )
}

/** 아이폰 단축어 자동화를 처음 만드는 사람을 위한 안내 */
export function IphoneGuide({ token }: { token: string | null }) {
    return (
        <>
            <Step title="2단계. 아이폰에서 자동화 만들기">
                <li>아이폰에 기본으로 있는 <Tap>단축어</Tap> 앱을 열어요. 없으면 App Store에서 &lsquo;단축어&rsquo;를 검색해 설치하세요.</li>
                <li>화면 아래 가운데의 <Tap>자동화</Tap>를 눌러요.</li>
                <li>오른쪽 위 <Tap>+</Tap>를 눌러요. 처음이라면 <Tap>새로운 자동화</Tap> 버튼이 보여요.</li>
                <li>목록을 내려 <Tap>메시지</Tap>를 골라요.</li>
                <li>
                    <Tap>메시지 포함 내용</Tap>에 <b>승인</b>이라고 입력해요. 최신 iOS에서는 <Tap>메시지 다음을 포함 승인</Tap>처럼
                    보여요. <Tap>보낸 사람</Tap>은 비워 두세요.
                </li>
                <li><Tap>즉시 실행</Tap>을 고르고 오른쪽 위 <Tap>다음</Tap>을 눌러요. 그래야 결제할 때마다 묻지 않아요. 이 메뉴가 안 보이면 다음으로 넘어가세요.</li>
                <li><Tap>새로운 빈 자동화</Tap> 또는 <Tap>새로운 단축어 생성</Tap>을 눌러요. 조건 아래에 바로 검색창이 보이면 3단계로 가세요.</li>
            </Step>

            <Step title="3단계. 가계부로 보내기 설정">
                <li>검색창에 <b>URL 콘텐츠</b>를 입력하고 <Tap>URL 콘텐츠 가져오기</Tap>를 눌러요.</li>
                <li>
                    흐리게 보이는 <Tap>URL</Tap> 칸을 누르고 아래 주소를 붙여넣어요.
                    <div className="mt-2"><CopyRow label="받는 주소" value={`${window.location.origin}/api/card-import`} /></div>
                </li>
                <li>주소 옆 <Tap>화살표(더 보기)</Tap>를 눌러 설정을 펼치고, <Tap>메소드</Tap>(또는 방법)를 GET에서 <Tap>POST</Tap>로 바꿔요.</li>
                <li><Tap>본문 요청</Tap>이 <Tap>JSON</Tap>인지 확인해요.</li>
                <li>
                    <Tap>새로운 필드 추가</Tap> → <Tap>텍스트</Tap>를 눌러요. 왼쪽 칸에는 <b>token</b>, 오른쪽 칸에는 내 토큰을 붙여넣어요.
                    <div className="mt-2">
                        {token ? (
                            <CopyRow label="내 토큰" value={token} />
                        ) : (
                            <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-800">
                                1단계에서 토큰을 발급하면 여기에 나타나요. 전에 발급한 토큰은 다시 볼 수 없어요.
                            </p>
                        )}
                    </div>
                </li>
                <li>
                    <Tap>새로운 필드 추가</Tap> → <Tap>텍스트</Tap>를 한 번 더 눌러요. 왼쪽 칸에는 <b>text</b>를 입력해요.
                    오른쪽 칸은 누른 뒤 글자를 치지 말고, 키보드 위에 나오는 <Tap>단축어 입력</Tap>을 골라요.
                    <b> 이 항목이 없으면 연결은 되어도 결제가 등록되지 않아요.</b>
                </li>
                <li>
                    <b>token과 text 두 줄이 모두 있는지</b> 확인하세요. 둘 다 영어 소문자예요.
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-gray-200 px-4 py-3 text-xs">
                        <dt className="text-gray-500">메소드</dt><dd>POST</dd>
                        <dt className="text-gray-500">본문 요청</dt><dd>JSON</dd>
                        <dt className="font-semibold text-gray-900">token</dt><dd>mt_로 시작하는 긴 글자</dd>
                        <dt className="font-semibold text-gray-900">text</dt>
                        <dd><span className="rounded-md bg-blue-100 px-1.5 py-0.5 font-semibold text-blue-700">단축어 입력</span></dd>
                    </dl>
                </li>
            </Step>

            <Step title="4단계. 시험하고 저장하기">
                <li>화면 아래 <Tap>▶</Tap>를 눌러요. 연결을 허용할지 물으면 <Tap>항상 허용</Tap> 또는 <Tap>허용</Tap>을 눌러요.</li>
                <li>결과에 <b>연결됐어요</b>가 보이면 주소와 토큰이 맞아요. 이때는 문자가 없어서 지출은 등록되지 않아요.</li>
                <li><Tap>완료</Tap>를 눌러 저장해요. 완료가 없으면 왼쪽 위 <Tap>&lt;</Tap>를 누르면 저장돼요.</li>
                <li>다른 휴대폰에서 내 번호로 <b>승인 1,000원 시험</b>이라고 문자를 보내요. 내역에 &lsquo;시험&rsquo; 1,000원이 보이면 끝이에요. 확인한 뒤 그 내역은 지우세요.</li>
            </Step>

            <Step title="5단계. 취소 문자도 반영하기">
                <li>취소 문자에는 &lsquo;승인&rsquo;이 없는 카드가 있어서 자동화가 하나 더 필요해요. 신한카드가 그래요.</li>
                <li>단축어 앱의 <Tap>자동화</Tap> 목록에서 방금 만든 자동화를 길게 눌러 <Tap>복제</Tap>하세요. 복제가 없으면 2~4단계로 하나 더 만드세요.</li>
                <li>새 자동화의 메시지 포함 내용만 <b>승인</b>에서 <b>취소</b>로 바꿔요. 토큰은 다시 발급하지 말고 그대로 쓰세요.</li>
                <li>취소 문자가 오면 원래 지출은 그대로 두고, 같은 금액이 마이너스 내역으로 하나 더 들어가요.</li>
                <li>&lsquo;승인취소&rsquo; 문자가 와서 둘 다 실행되어도 한 번만 처리돼요.</li>
            </Step>

            <section>
                <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">잘 안될 때</h2>
                <Card className="bg-white rounded-2xl p-5 shadow-sm border-0">
                    <Help title="메뉴 이름이 안내와 달라요">
                        <p>iOS 버전에 따라 이름이나 위치가 조금 다를 수 있어요. 뜻이 같은 메뉴를 고르면 돼요.</p>
                    </Help>
                    <Help title="‘연결 토큰이 올바르지 않아요’라고 나와요">
                        <p>1단계에서 토큰을 다시 발급하고, 3단계의 token 오른쪽 칸을 모두 지운 뒤 새 토큰을 붙여넣으세요.</p>
                    </Help>
                    <Help title="‘요청 형식이 올바르지 않아요’라고 나와요">
                        <p>메소드가 POST, 본문 요청이 JSON인지 보고, token과 text의 철자를 확인하세요. 앞뒤에 빈칸이 있어도 안 돼요.</p>
                    </Help>
                    <Help title="‘text 항목이 없어요’라고 나와요">
                        <p>3단계의 6번을 따라 text를 추가하세요. 이미 있다면 철자가 영어 소문자 text인지, 오른쪽 칸이 비어 있지 않은지 확인하세요.</p>
                        <p>모두 맞는데 ▶ 시험에서만 이렇게 나오면 괜찮아요. 다른 휴대폰에서 문자를 보내 확인하세요.</p>
                    </Help>
                    <Help title="실행 중에서 멈춰 있어요">
                        <p>실행 중 표시를 눌러 중지하거나 단축어 앱을 완전히 닫았다가 다시 여세요. 자동화에 URL 콘텐츠 가져오기 말고 다른 동작이 있으면 지우세요.</p>
                    </Help>
                    <Help title="시험은 됐는데 결제가 등록되지 않아요">
                        <p>이 화면 위쪽에 &lsquo;확인이 필요한 카드 결제&rsquo; 안내가 있는지 먼저 보세요. 읽지 못한 결제가 거기에 남아요.</p>
                        <p>없다면 자동화가 &lsquo;즉시 실행&rsquo;인지, text 오른쪽 칸이 직접 친 글자가 아니라 &lsquo;단축어 입력&rsquo;인지 확인하세요.</p>
                        <p>카드 문자에 &lsquo;승인&rsquo;이라는 말이 없으면 메시지 포함 내용을 &lsquo;누적&rsquo;으로 바꾸세요.</p>
                    </Help>
                    <Help title="문자 대신 카드 앱 알림만 와요 (iOS 27 이상)">
                        <p>2단계에서 &lsquo;메시지&rsquo; 대신 &lsquo;앱 알림&rsquo;을 고르고 카드 앱만 선택하세요. text에는 알림의 제목과 본문을 모두 넣어요.</p>
                        <p>문자 자동화도 함께 쓴다면 텍스트 필드를 하나 더 추가해 왼쪽에 source, 오른쪽에 앱이라고 입력하세요. 같은 결제가 두 번 등록되지 않게 해 줘요.</p>
                        <p>이 방법은 아직 실제 아이폰에서 확인하지 못했어요. 카드사에서 문자 알림을 켤 수 있다면 문자를 추천해요.</p>
                    </Help>
                    <Help title="자동 등록을 그만하고 싶어요">
                        <p>단축어 앱의 자동화에서 만든 자동화를 끄거나 지우면 돼요.</p>
                    </Help>
                </Card>
            </section>
        </>
    )
}
