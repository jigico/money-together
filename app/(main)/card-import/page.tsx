"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronLeft, KeyRound } from "lucide-react"
import { AndroidConnect } from "@/components/card-import/android-connect"
import { IphoneGuide } from "@/components/card-import/iphone-guide"
import { CardImportReviewNotice } from "@/components/card-import/review-notice"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getAndroidApp } from "@/lib/android-app"
import { getCardImportConnection, issueCardImportToken } from "@/lib/supabase/card-import"

export default function CardImportPage() {
    const [loading, setLoading] = useState(true)
    const [connection, setConnection] = useState<{ last_used_at: string | null } | null>(null)
    const [token, setToken] = useState<string | null>(null)
    const [issuing, setIssuing] = useState(false)

    useEffect(() => {
        getCardImportConnection().then((data) => {
            setConnection(data)
            setLoading(false)
        })

        // 단축어 앱에서 시험하고 돌아오면 연결 상태를 새로 읽는다
        const refresh = () => {
            if (document.visibilityState === 'visible') getCardImportConnection().then((data) => data && setConnection(data))
        }
        document.addEventListener('visibilitychange', refresh)
        return () => document.removeEventListener('visibilitychange', refresh)
    }, [])

    const handleIssue = async (): Promise<string | null> => {
        if (connection?.last_used_at && !confirm('다시 발급하면 지금 연결된 휴대폰은 새 토큰을 넣을 때까지 등록이 멈춥니다. 계속할까요?')) return null
        setIssuing(true)
        const issued = await issueCardImportToken()
        setIssuing(false)
        if (!issued) {
            alert('토큰을 발급하지 못했습니다. 다시 시도해주세요.')
            return null
        }
        setToken(issued)
        setConnection({ last_used_at: null })
        return issued
    }

    const status = !connection
        ? '아직 연결하지 않았어요'
        : connection.last_used_at
            ? `마지막 수신: ${new Date(connection.last_used_at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}`
            : '토큰을 발급했고, 휴대폰의 첫 연결을 기다리고 있어요'

    return (
        <div className="min-h-screen bg-[#F5F5F7] pb-32">
            <header className="flex items-center justify-between px-4 pt-14 pb-4">
                <Link
                    href="/profile"
                    aria-label="뒤로"
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/80 shadow-sm active:scale-95 transition-transform"
                >
                    <ChevronLeft className="w-5 h-5 text-gray-900" />
                </Link>
                <h1 className="text-lg font-semibold text-gray-900">카드 결제 자동 등록</h1>
                <div className="w-10" />
            </header>

            <div className="px-5 pb-6 empty:hidden">
                <CardImportReviewNotice />
            </div>

            {loading ? (
                <div role="status" aria-label="불러오는 중" className="px-5 space-y-4">
                    <Skeleton className="h-40 rounded-2xl" />
                    <Skeleton className="h-40 rounded-2xl" />
                </div>
            ) : getAndroidApp() ? (
                <div className="px-5 space-y-6">
                    <AndroidConnect received={status} issuing={issuing} issue={handleIssue} />
                </div>
            ) : (
                <div className="px-5 space-y-6">
                    <section>
                        <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">1단계. 토큰 발급</h2>
                        <Card className="bg-white rounded-2xl p-5 shadow-sm border-0 space-y-3">
                            <p className="text-sm text-gray-700">
                                토큰은 내 휴대폰이 보낸 것인지 확인하는 비밀번호예요. 다른 사람에게 보내지 마세요.
                            </p>
                            <p className="text-sm font-semibold text-gray-900">{status}</p>
                            {token && (
                                <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
                                    토큰을 발급했어요. 이 화면을 닫지 말고 아래 순서대로 따라 하세요. 토큰은 3단계에서 복사해요.
                                </p>
                            )}
                            <button
                                type="button"
                                onClick={handleIssue}
                                disabled={issuing}
                                className="w-full rounded-2xl bg-[#0047AB] py-3.5 flex items-center justify-center gap-2 font-semibold text-white active:scale-[0.98] transition-transform disabled:opacity-50"
                            >
                                <KeyRound className="w-4 h-4" />
                                {issuing ? '발급 중...' : connection ? '토큰 다시 발급' : '토큰 발급'}
                            </button>
                        </Card>
                    </section>

                    <IphoneGuide token={token} />
                </div>
            )}
        </div>
    )
}
