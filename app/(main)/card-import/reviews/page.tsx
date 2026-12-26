"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { deleteCardImportReview, getCardImportReviews } from "@/lib/supabase/card-import"
import type { CardImportReview } from "@/types/database"

const REASON_LABEL: Record<CardImportReview['reason'], string> = {
    unreadable: '내용을 정확히 읽지 못했어요',
    duplicate: '같은 금액이 연달아 결제됐어요',
    cancel: '취소된 결제인데 맞는 지출을 찾지 못했어요. 등록하면 마이너스 내역으로 들어가요',
}

export default function CardImportReviewsPage() {
    const router = useRouter()
    const [loading, setLoading] = useState(true)
    const [reviews, setReviews] = useState<CardImportReview[]>([])

    useEffect(() => {
        getCardImportReviews().then((data) => {
            setReviews(data)
            setLoading(false)
        })
    }, [])

    const handleDismiss = async (id: string) => {
        if (!confirm('이 결제를 등록하지 않고 목록에서 지울까요?')) return
        if (await deleteCardImportReview(id)) {
            setReviews((prev) => prev.filter((review) => review.id !== id))
        } else {
            alert('지우지 못했습니다. 다시 시도해주세요.')
        }
    }

    return (
        <div className="min-h-screen bg-[#F5F5F7] pb-32">
            <header className="flex items-center justify-between px-4 pt-14 pb-4">
                <button
                    type="button"
                    onClick={() => router.back()}
                    aria-label="뒤로"
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/80 shadow-sm active:scale-95 transition-transform"
                >
                    <ChevronLeft className="w-5 h-5 text-gray-900" />
                </button>
                <h1 className="text-lg font-semibold text-gray-900">확인 필요한 카드 결제</h1>
                <div className="w-10" />
            </header>

            {loading ? (
                <div role="status" aria-label="불러오는 중" className="px-5 space-y-3">
                    <Skeleton className="h-40 rounded-2xl" />
                    <Skeleton className="h-40 rounded-2xl" />
                </div>
            ) : reviews.length === 0 ? (
                <p className="px-5 py-20 text-center font-medium text-gray-500">확인할 카드 결제가 없어요</p>
            ) : (
                <div className="px-5">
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
                                    <Link
                                        href={`/add?import=${review.id}`}
                                        className="flex-1 rounded-xl bg-[#0047AB] py-3 text-center text-sm font-semibold text-white active:scale-[0.98] transition-transform"
                                    >
                                        {review.reason === 'cancel' ? '마이너스로 등록' : '내역 등록'}
                                    </Link>
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
