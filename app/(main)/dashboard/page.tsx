"use client"

import { useEffect, useState } from "react"
import { UserAvatars } from "@/components/dashboard/user-avatars"
import { SpendingSummaryCard } from "@/components/dashboard/spending-summary-card"
import { QuickStatsGrid } from "@/components/dashboard/quick-stats-grid"
import { TransactionList, type Transaction } from "@/components/dashboard/transaction-list"
import { FloatingActionButton } from "@/components/dashboard/floating-action-button"
import { getTransactions, getDashboardSummary, getMembers } from "@/lib/supabase/queries"
import { getBudget } from "@/lib/supabase/budget"
import { IncomeRatioCard } from "@/components/dashboard/income-ratio-card"
import { Skeleton } from "@/components/ui/skeleton"
import type { Member } from "@/types/database"

export default function MoneyTogetherDashboard() {
    const [transactions, setTransactions] = useState<Transaction[]>([])
    const [members, setMembers] = useState<Member[]>([])
    const [totalSpent, setTotalSpent] = useState(0)
    const [todaySpent, setTodaySpent] = useState(0)
    const [monthlyChange, setMonthlyChange] = useState<number | null>(null)
    const [budget, setBudget] = useState(2_000_000)
    const [income, setIncome] = useState(0)
    const [savingsTotal, setSavingsTotal] = useState(0)
    const [investmentTotal, setInvestmentTotal] = useState(0)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        async function fetchData() {
            setLoading(true)
            try {
                // 현재 월의 시작일과 종료일
                const now = new Date()
                const year = now.getFullYear()
                const month = now.getMonth() + 1
                const pad = (n: number) => String(n).padStart(2, '0')

                const startOfMonth = `${year}-${pad(month)}-01`
                const lastDay = new Date(year, month, 0).getDate()
                const endOfMonth = `${year}-${pad(month)}-${pad(lastDay)}`

                // 전월의 시작일과 종료일
                const prevMonth = month === 1 ? 12 : month - 1
                const prevYear = month === 1 ? year - 1 : year
                const startOfLastMonth = `${prevYear}-${pad(prevMonth)}-01`
                const lastDayOfPrev = new Date(prevYear, prevMonth, 0).getDate()
                const endOfLastMonth = `${prevYear}-${pad(prevMonth)}-${pad(lastDayOfPrev)}`

                // 오늘 날짜
                const today = `${year}-${pad(month)}-${pad(now.getDate())}`

                // 데이터 가져오기 (통합 쿼리: 4개 → 2개로 감소))
                const [recentTransactions, thisSummary, lastSummary, todaySummary, membersData, budgetAmount] = await Promise.all([
                    getTransactions(undefined, undefined, 5),
                    getDashboardSummary(startOfMonth, endOfMonth),
                    getDashboardSummary(startOfLastMonth, endOfLastMonth),
                    getDashboardSummary(today, today),
                    getMembers(),
                    getBudget(year, month),
                ])

                setTransactions(recentTransactions)
                setTotalSpent(thisSummary.expense)
                setTodaySpent(todaySummary.expense)
                setMembers(membersData)
                setBudget(budgetAmount)
                setIncome(thisSummary.income)
                setSavingsTotal(thisSummary.savings)
                setInvestmentTotal(thisSummary.investment)

                // 전월 대비 계산
                if (lastSummary.expense > 0) {
                    const change = ((thisSummary.expense - lastSummary.expense) / lastSummary.expense) * 100
                    setMonthlyChange(Math.round(change * 10) / 10) // 소수점 1자리
                } else {
                    setMonthlyChange(null) // 전월 데이터 없음
                }
            } catch (error) {
                console.error('Error fetching dashboard data:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [])

    // 로딩 상태
    if (loading) {
        return (
            <div role="status" aria-label="불러오는 중" className="min-h-screen bg-[#F5F5F7] pb-24">
                <div className="px-5 pt-14 pb-8">
                    <div className="flex items-center justify-between mb-8">
                        <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">머니투게더</h1>
                        <Skeleton className="h-8 w-14 rounded-full" />
                    </div>

                    {/* 이번 달 지출 */}
                    <div className="bg-white rounded-3xl p-6 shadow-sm">
                        <Skeleton className="h-5 w-20 mb-2" />
                        <Skeleton className="h-12 w-56" />
                        <div className="mt-4 pt-4 border-t border-gray-200">
                            <Skeleton className="h-5 mb-1" />
                            <Skeleton className="h-5 mb-3" />
                            <Skeleton className="h-2 rounded-full" />
                        </div>
                    </div>
                </div>

                {/* 수입 배분 */}
                <div className="bg-white rounded-3xl p-6 shadow-sm mx-5 mb-6">
                    <Skeleton className="h-5 w-32 mb-4" />
                    <Skeleton className="h-14 w-40 mb-4" />
                    <Skeleton className="h-3 rounded-full mb-4" />
                    <div className="space-y-2">
                        {[0, 1, 2].map((i) => (
                            <Skeleton key={i} className="h-6 bg-gray-100" />
                        ))}
                    </div>
                </div>

                {/* 전월 대비·오늘 지출 */}
                <div className="grid grid-cols-2 gap-3 px-5 mb-8">
                    {[0, 1].map((i) => (
                        <div key={i} className="bg-white rounded-2xl p-5 shadow-sm">
                            <Skeleton className="w-10 h-10 rounded-full mb-2" />
                            <Skeleton className="h-4 w-14 mb-1" />
                            <Skeleton className="h-7 w-20" />
                        </div>
                    ))}
                </div>

                {/* 최근 내역 */}
                <div className="px-5">
                    <Skeleton className="h-7 w-24 mb-4" />
                    <div className="bg-white rounded-3xl shadow-sm divide-y divide-gray-100">
                        {[0, 1, 2, 3, 4].map((i) => (
                            <div key={i} className="px-5 py-4 flex items-center gap-4">
                                <Skeleton className="w-11 h-11 rounded-2xl" />
                                <div className="flex-1 space-y-2">
                                    <Skeleton className="h-4 w-20" />
                                    <Skeleton className="h-3 w-28" />
                                </div>
                                <Skeleton className="h-5 w-20" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#F5F5F7] pb-24">
            {/* Header */}
            <div className="px-5 pt-14 pb-8">
                <div className="flex items-center justify-between mb-8">
                    <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">머니투게더</h1>
                    <UserAvatars members={members} />
                </div>

                {/* Total Spending Card */}
                <SpendingSummaryCard totalSpent={totalSpent} budget={budget} />
            </div>

            {/* Income Ratio Card */}
            <IncomeRatioCard
                income={income}
                expense={totalSpent}
                savings={savingsTotal}
                investment={investmentTotal}
            />

            {/* Quick Stats */}
            <QuickStatsGrid monthlyChange={monthlyChange} todaySpent={todaySpent} className="px-5 mb-8" />

            {/* Recent Transactions */}
            <TransactionList transactions={transactions} className="px-5" />

            {/* Floating Action Button */}
            <FloatingActionButton />
        </div>
    )
}
