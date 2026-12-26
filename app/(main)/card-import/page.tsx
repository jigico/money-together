"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Check, ChevronLeft, Copy, KeyRound } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
    deleteCardImportReview,
    getCardImportConnection,
    getCardImportReviews,
    issueCardImportToken,
} from "@/lib/supabase/card-import"
import type { CardImportReview } from "@/types/database"

const REASON_LABEL: Record<CardImportReview['reason'], string> = {
    unreadable: '내용을 정확히 읽지 못했어요',
    duplicate: '같은 금액이 연달아 결제됐어요',
    cancel: '취소된 결제예요. 등록한 내역이 있으면 직접 지워 주세요',
}

function CopyRow({ label, value }: { label: string; value: string }) {
    const [copied, setCopied] = useState(false)
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            alert('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요.')
        }
    }
    return (
        <div className="flex items-center gap-3 rounded-xl bg-gray-50 px-4 py-3">
            <div className="min-w-0 flex-1">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="break-all text-sm font-medium text-gray-900">{value}</p>
            </div>
            <button
                type="button"
                onClick={copy}
                aria-label={`${label} 복사`}
                className="w-10 h-10 flex-shrink-0 rounded-xl bg-white shadow-sm flex items-center justify-center active:scale-95 transition-transform"
            >
                {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-gray-600" />}
            </button>
        </div>
    )
}

export default function CardImportPage() {
    const [loading, setLoading] = useState(true)
    const [connection, setConnection] = useState<{ last_used_at: string | null } | null>(null)
    const [reviews, setReviews] = useState<CardImportReview[]>([])
    const [token, setToken] = useState<string | null>(null)
    const [issuing, setIssuing] = useState(false)

    useEffect(() => {
        Promise.all([getCardImportConnection(), getCardImportReviews()]).then(([connectionData, reviewsData]) => {
            setConnection(connectionData)
            setReviews(reviewsData)
            setLoading(false)
        })
    }, [])

    const handleIssue = async () => {
        if (connection && !confirm('다시 발급하면 지금 연결된 휴대폰은 새 토큰을 넣을 때까지 등록이 멈춥니다. 계속할까요?')) return
        setIssuing(true)
        const issued = await issueCardImportToken()
        setIssuing(false)
        if (!issued) {
            alert('토큰을 발급하지 못했습니다. 다시 시도해주세요.')
            return
        }
        setToken(issued)
        setConnection({ last_used_at: null })
    }

    const handleDismiss = async (id: string) => {
        if (!confirm('이 결제를 등록하지 않고 목록에서 지울까요?')) return
        if (await deleteCardImportReview(id)) {
            setReviews((prev) => prev.filter((review) => review.id !== id))
        } else {
            alert('지우지 못했습니다. 다시 시도해주세요.')
        }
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

            {loading ? (
                <div role="status" aria-label="불러오는 중" className="px-5 space-y-4">
                    <Skeleton className="h-40 rounded-2xl" />
                    <Skeleton className="h-40 rounded-2xl" />
                </div>
            ) : (
                <div className="px-5 space-y-6">
                    {reviews.length > 0 && (
                        <section>
                            <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">확인 필요 {reviews.length}건</h2>
                            <div className="space-y-3">
                                {reviews.map((review) => (
                                    <Card key={review.id} className="bg-white rounded-2xl p-5 shadow-sm border-0">
                                        <p className="text-sm font-semibold text-amber-700">{REASON_LABEL[review.reason]}</p>
                                        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">{review.raw_text}</p>
                                        <p className="mt-2 text-xs text-gray-400">
                                            {review.source && `${review.source} · `}
                                            {new Date(review.received_at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}
                                        </p>
                                        <div className="mt-4 flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => handleDismiss(review.id)}
                                                className="flex-1 rounded-xl bg-gray-100 py-3 text-sm font-semibold text-gray-700 active:scale-[0.98] transition-transform"
                                            >
                                                지우기
                                            </button>
                                            {review.reason !== 'cancel' && (
                                                <Link
                                                    href={`/add?import=${review.id}`}
                                                    className="flex-1 rounded-xl bg-[#0047AB] py-3 text-center text-sm font-semibold text-white active:scale-[0.98] transition-transform"
                                                >
                                                    내역 등록
                                                </Link>
                                            )}
                                        </div>
                                    </Card>
                                ))}
                            </div>
                        </section>
                    )}

                    <section>
                        <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">내 휴대폰 연결</h2>
                        <Card className="bg-white rounded-2xl p-5 shadow-sm border-0 space-y-3">
                            <p className="text-sm text-gray-700">{status}</p>
                            {token && (
                                <>
                                    <CopyRow label="받는 주소" value={`${window.location.origin}/api/card-import`} />
                                    <CopyRow label="내 토큰" value={token} />
                                    <p className="text-xs text-gray-500">
                                        토큰은 지금만 볼 수 있어요. 다른 사람에게 보내지 마세요.
                                    </p>
                                </>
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

                    <section>
                        <h2 className="text-sm font-semibold text-gray-500 mb-3 px-2">아이폰 단축어 설정</h2>
                        <Card className="bg-white rounded-2xl p-5 shadow-sm border-0">
                            <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-700">
                                <li>단축어 앱에서 자동화를 새로 만들고 조건을 고르세요. 문자는 &lsquo;메시지&rsquo;, 카드 앱 알림은 &lsquo;앱 알림&rsquo;(iOS 27 이상)이에요.</li>
                                <li>앱 알림은 카드 앱만 고르세요. 문자는 내용에 &lsquo;승인&rsquo;이 있을 때로 하고, KB국민카드처럼 &lsquo;승인&rsquo;이 없으면 &lsquo;누적&rsquo;으로 하세요.</li>
                                <li>&lsquo;즉시 실행&rsquo;을 켜서 묻지 않고 실행되게 하세요.</li>
                                <li>&lsquo;URL 콘텐츠 가져오기&rsquo; 동작에 받는 주소를 넣고, 방법은 POST, 본문은 JSON으로 고르세요.</li>
                                <li>본문에 텍스트 항목 3개를 추가하세요. <b>token</b>은 내 토큰, <b>source</b>는 카드 앱 이름이나 &lsquo;문자&rsquo;, <b>text</b>는 받은 내용이에요. 앱 알림은 제목과 본문을 모두 넣으세요.</li>
                            </ol>
                        </Card>
                    </section>
                </div>
            )}
        </div>
    )
}
