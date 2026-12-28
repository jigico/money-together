"use client"

import { useEffect, useState, type ReactNode } from "react"
import { CheckCircle2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { getAndroidApp, getAndroidStatus, type AndroidAppStatus } from "@/lib/android-app"

const PAYMENT_APP = /카드|페이|pay|토스|뱅크|bank|은행|카카오톡/i

function Step({ title, done, children }: { title: string; done: boolean; children: ReactNode }) {
    return (
        <section>
            <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2 flex items-center gap-1.5">
                {title}
                {done && <CheckCircle2 aria-label="완료" className="w-4 h-4 text-green-600" />}
            </h2>
            <Card className="bg-white rounded-2xl p-5 shadow-sm border-0 space-y-3 text-sm leading-relaxed text-gray-700">{children}</Card>
        </section>
    )
}

function ActionButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="w-full rounded-2xl bg-[#0047AB] py-3.5 font-semibold text-white active:scale-[0.98] transition-transform disabled:opacity-50"
        >
            {children}
        </button>
    )
}

/** Android 앱에서 열었을 때의 연결 화면. issue는 토큰을 발급하고, 취소하거나 실패하면 null을 준다 */
export function AndroidConnect({ received, issuing, issue }: { received: string; issuing: boolean; issue: () => Promise<string | null> }) {
    const [status, setStatus] = useState<AndroidAppStatus | null>(getAndroidStatus)
    const [showAll, setShowAll] = useState(false)
    const refresh = () => setStatus(getAndroidStatus())

    // 휴대폰 설정 화면에서 돌아오면 바뀐 상태를 읽는다
    useEffect(() => {
        document.addEventListener('visibilitychange', refresh)
        return () => document.removeEventListener('visibilitychange', refresh)
    }, [])

    const app = getAndroidApp()
    if (!app || !status) return null

    const connect = async () => {
        const token = await issue()
        if (!token) return
        app.connect(token)
        refresh()
        // 앱이 보낸 '연결 확인'이 서버에 닿은 뒤 마지막 수신 시각을 다시 읽게 한다
        setTimeout(() => document.dispatchEvent(new Event('visibilitychange')), 3000)
    }

    const suggested = status.apps.filter((a) => a.sms || a.enabled || PAYMENT_APP.test(a.name))
    const apps = (showAll ? status.apps : suggested).slice().sort((a, b) => Number(b.sms) - Number(a.sms) || a.name.localeCompare(b.name, 'ko'))

    return (
        <>
            <Step title="1단계. 이 휴대폰 연결" done={status.connected}>
                <p>카드 문자와 카드 앱 알림이 오면 내 지출로 자동 등록해요.</p>
                <p className="font-semibold text-gray-900">{status.connected ? received : '이 휴대폰은 아직 연결하지 않았어요'}</p>
                <ActionButton onClick={connect} disabled={issuing}>
                    {issuing ? '연결 중...' : status.connected ? '다시 연결' : '이 휴대폰 연결'}
                </ActionButton>
            </Step>

            <Step title="2단계. 알림 읽기 허용" done={status.notificationAccess}>
                <p>아래 버튼을 누르고 목록에서 <b>머니투게더</b>를 켜세요. 3단계에서 고른 앱의 결제 알림만 보내고, 나머지는 저장하지 않아요.</p>
                {!status.notificationAccess && (
                    <>
                        <ActionButton onClick={() => app.openNotificationAccess()}>알림 읽기 설정 열기</ActionButton>
                        <details>
                            <summary className="cursor-pointer font-semibold text-gray-900">&lsquo;제한된 설정&rsquo;이라고 나오며 켜지지 않아요</summary>
                            <p className="mt-2">
                                위 버튼으로 한 번 켜 본 다음, 아래 버튼으로 앱 정보를 여세요. 오른쪽 위 메뉴(⋮)에서
                                <b> 제한된 설정 허용</b>을 누르고 다시 켜면 돼요.
                            </p>
                            <button type="button" onClick={() => app.openAppInfo()} className="mt-3 w-full rounded-xl bg-gray-100 py-3 font-semibold text-gray-700">
                                앱 정보 열기
                            </button>
                        </details>
                    </>
                )}
            </Step>

            <Step title="3단계. 알림을 읽을 앱 고르기" done={status.apps.some((a) => a.enabled)}>
                <p>카드 문자를 받는 문자 앱과 쓰고 있는 카드 앱을 고르세요. 카드사가 카카오톡으로 알려주면 카카오톡도 고르세요.</p>
                <ul className="divide-y divide-gray-100">
                    {apps.map((a) => (
                        <li key={a.id}>
                            <label className="flex items-center gap-3 py-3 text-[15px] text-gray-900">
                                <input
                                    type="checkbox"
                                    checked={a.enabled}
                                    onChange={(e) => { app.setApp(a.id, e.target.checked); refresh() }}
                                    className="w-5 h-5 accent-[#0047AB]"
                                />
                                {a.name}{a.sms && ' (문자)'}
                            </label>
                        </li>
                    ))}
                </ul>
                {!showAll && (
                    <button type="button" onClick={() => setShowAll(true)} className="w-full rounded-xl bg-gray-100 py-3 font-semibold text-gray-700">
                        다른 앱 모두 보기
                    </button>
                )}
            </Step>

            <Step title="4단계. 배터리 제한 풀기" done={status.batteryUnrestricted}>
                <p>휴대폰이 배터리를 아끼려고 앱을 멈추면 등록이 늦어지거나 빠질 수 있어요.</p>
                {!status.batteryUnrestricted && <ActionButton onClick={() => app.allowBackground()}>배터리 제한 풀기</ActionButton>}
            </Step>

            <Step title="5단계. 시험하기" done={false}>
                <p>다른 휴대폰에서 내 번호로 <b>승인 1,000원 시험</b>이라고 문자를 보내세요. 내역에 &lsquo;시험&rsquo; 1,000원이 보이면 끝이에요. 확인한 뒤 그 내역은 지우세요.</p>
            </Step>
        </>
    )
}
