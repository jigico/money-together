"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronRight, CreditCard } from "lucide-react"
import { getCardImportReviews } from "@/lib/supabase/card-import"

/** 자동 등록하지 못한 카드 결제가 있을 때만 보이는 안내 */
export function CardImportReviewNotice() {
    const [count, setCount] = useState(0)

    useEffect(() => {
        getCardImportReviews().then((reviews) => setCount(reviews.length))
    }, [])

    if (count === 0) return null

    return (
        <Link
            href="/card-import/reviews"
            className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 active:scale-[0.98] transition-transform"
        >
            <CreditCard className="w-5 h-5" />
            <span className="flex-1">확인이 필요한 카드 결제 {count}건</span>
            <ChevronRight className="w-4 h-4" />
        </Link>
    )
}
