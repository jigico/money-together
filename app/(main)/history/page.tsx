"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Plus, CreditCard, Home, User, Calendar, List, SlidersHorizontal, X, ShieldCheck, Smartphone, Repeat, Receipt } from "lucide-react"
import Link from "next/link"
import { CardImportReviewNotice } from "@/components/card-import/review-notice"
import { motion, AnimatePresence } from "framer-motion"
import { getTransactions, getCategories, getMembers } from "@/lib/supabase/queries"
import type { TransactionUI, Category, Member, TransactionType } from "@/types/database"
import { Utensils, Car, Coffee, ShoppingBasket, Home as HomeIcon, Hospital, MoreHorizontal, Heart, Gamepad2, Plane, Shirt, Theater, Hotel, Gift, GraduationCap, Baby, Banknote, Briefcase, Landmark, CircleDollarSign, PiggyBank, Building2, Shield, TrendingUp, BarChart2, Building, Bitcoin } from "lucide-react"
import { FilterModal } from "@/components/history/filter-modal"
import { Skeleton } from "@/components/ui/skeleton"

const iconMap: Record<string, any> = {
    '식비': Utensils,
    '교통': Car,
    '카페': Coffee,
    '생활': ShoppingBasket,
    '주거': HomeIcon,
    '병원': Hospital,
    '건강': Heart,
    '여가': Gamepad2,
    '여행': Plane,
    '의복/미용': Shirt,
    '자동차': Car,
    '문화/여가': Theater,
    '여행/숙박': Hotel,
    '경조사': Gift,
    '교육': GraduationCap,
    '육아': Baby,
    '선물': Gift,
    '보험': ShieldCheck,
    '통신': Smartphone,
    '구독': Repeat,
    '세금/공과금': Receipt,
    '기타': MoreHorizontal,
    // 수입
    '급여': Banknote,
    '부업': Briefcase,
    '이자': Landmark,
    '기타수입': CircleDollarSign,
    // 저축
    '적금': PiggyBank,
    '청약': Building2,
    '비상금': Shield,
    // 투자
    '주식': TrendingUp,
    '펀드': BarChart2,
    '부동산': Building,
    '코인': Bitcoin,
}

const colorMap: Record<string, string> = {
    '식비': 'bg-orange-100 text-orange-600',
    '교통': 'bg-blue-100 text-blue-600',
    '카페': 'bg-amber-100 text-amber-700',
    '생활': 'bg-purple-100 text-purple-600',
    '주거': 'bg-green-100 text-green-600',
    '병원': 'bg-pink-100 text-pink-600',
    '건강': 'bg-red-100 text-red-600',
    '여가': 'bg-indigo-100 text-indigo-600',
    '여행': 'bg-cyan-100 text-cyan-600',
    '의복/미용': 'bg-pink-100 text-pink-600',
    '자동차': 'bg-blue-100 text-blue-600',
    '문화/여가': 'bg-purple-100 text-purple-600',
    '여행/숙박': 'bg-cyan-100 text-cyan-600',
    '경조사': 'bg-amber-100 text-amber-600',
    '교육': 'bg-green-100 text-green-600',
    '육아': 'bg-yellow-100 text-yellow-600',
    '선물': 'bg-pink-100 text-pink-600',
    '보험': 'bg-teal-100 text-teal-600',
    '통신': 'bg-sky-100 text-sky-600',
    '구독': 'bg-rose-100 text-rose-600',
    '세금/공과금': 'bg-slate-100 text-slate-600',
    '기타': 'bg-gray-100 text-gray-600',
    // 수입
    '급여': 'bg-green-100 text-green-700',
    '부업': 'bg-emerald-100 text-emerald-600',
    '이자': 'bg-teal-100 text-teal-600',
    '기타수입': 'bg-green-100 text-green-600',
    // 저축
    '적금': 'bg-blue-100 text-blue-600',
    '청약': 'bg-sky-100 text-sky-600',
    '비상금': 'bg-indigo-100 text-indigo-600',
    // 투자
    '주식': 'bg-purple-100 text-purple-600',
    '펀드': 'bg-violet-100 text-violet-600',
    '부동산': 'bg-purple-100 text-purple-700',
    '코인': 'bg-amber-100 text-amber-600',
}

function getDayOfWeek(dateStr: string): string {
    const days = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"]
    const date = new Date(dateStr)
    return days[date.getDay()]
}

function formatDateHeader(dateStr: string): string {
    const date = new Date(dateStr)
    const month = date.getMonth() + 1
    const day = date.getDate()
    const dayOfWeek = getDayOfWeek(dateStr)
    return `${month}월 ${day}일 ${dayOfWeek}`
}

interface GroupedTransaction {
    date: string
    items: TransactionUI[]
    total: number
    totalIncome: number
}

function groupByDate(transactions: TransactionUI[]): GroupedTransaction[] {
    const groups: Record<string, TransactionUI[]> = {}

    transactions.forEach((transaction) => {
        const dateKey = transaction.rawDate || new Date().toISOString().split('T')[0]
        if (!groups[dateKey]) {
            groups[dateKey] = []
        }
        groups[dateKey].push(transaction)
    })

    return Object.entries(groups)
        .sort(([a], [b]) => new Date(b).getTime() - new Date(a).getTime())
        .map(([date, items]) => ({
            date,
            items,
            total: items
                .filter(item => item.transactionType === 'expense')
                .reduce((sum, item) => sum + item.amount, 0),
            totalIncome: items
                .filter(item => item.transactionType === 'income')
                .reduce((sum, item) => sum + item.amount, 0),
        }))
}

// 날짜별 지출 합계 계산 (expense만)
function getDailySpending(transactions: TransactionUI[]): Record<string, number> {
    const dailySpending: Record<string, number> = {}

    transactions
        .filter(tx => tx.transactionType === 'expense')
        .forEach((tx) => {
            const dateKey = tx.rawDate
            if (!dailySpending[dateKey]) {
                dailySpending[dateKey] = 0
            }
            dailySpending[dateKey] += tx.amount
        })

    return dailySpending
}

// 타임라인 생성 함수 (현재+2년부터 과거로)
function generateTimeline() {
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() + 1 // 1-12
    const endYear = currentYear + 2
    const startYear = 2020 // 시작 년도

    const timeline: { year: number, month: number, label: string }[] = []

    // 종료 년월부터 시작 년월까지 역순으로
    for (let year = endYear; year >= startYear; year--) {
        // 각 년도의 시작 월과 끝 월 결정
        let monthStart = 12
        let monthEnd = 1

        // 미래 년도(endYear)는 현재 월까지만
        if (year === endYear) {
            monthStart = currentMonth
        }

        // 현재 년도는 12월까지
        if (year === currentYear) {
            monthStart = 12
        }

        for (let month = monthStart; month >= monthEnd; month--) {
            timeline.push({
                year,
                month,
                label: `${year}년 ${month}월`
            })
        }
    }

    return timeline
}

const TRANSACTION_TYPES: TransactionType[] = ['expense', 'income', 'savings', 'investment']

function HistoryContent() {
    // 통계 → 카테고리 상세에서 딥링크로 진입 시 초기 월/필터를 URL에서 받는다
    // 예: /history?category=식비&type=expense&year=2026&month=7
    const searchParams = useSearchParams()

    const [currentYear, setCurrentYear] = useState(
        () => Number(searchParams.get('year')) || new Date().getFullYear()
    )
    const [currentMonth, setCurrentMonth] = useState(() => {
        const m = Number(searchParams.get('month'))
        return m >= 1 && m <= 12 ? m - 1 : new Date().getMonth()
    })
    const [isTimelineOpen, setIsTimelineOpen] = useState(false)
    const [transactions, setTransactions] = useState<TransactionUI[]>([])
    const [loading, setLoading] = useState(true)
    const [viewType, setViewType] = useState<'list' | 'calendar'>('list')
    const [selectedDate, setSelectedDate] = useState<string | null>(null)
    const [members, setMembers] = useState<Member[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [isFilterOpen, setIsFilterOpen] = useState(false)
    const [filterMember, setFilterMember] = useState<string | null>(null)
    const [filterCategoryGroup, setFilterCategoryGroup] = useState<TransactionType | null>(() => {
        const t = searchParams.get('type') as TransactionType | null
        return t && TRANSACTION_TYPES.includes(t) ? t : null
    })
    const [filterCategory, setFilterCategory] = useState<string | null>(
        () => searchParams.get('category')
    )

    // Scroll to selected date when timeline opens
    useEffect(() => {
        if (isTimelineOpen) {
            setTimeout(() => {
                const selectedElement = document.getElementById('selected-date')
                if (selectedElement) {
                    selectedElement.scrollIntoView({ block: 'center', behavior: 'smooth' })
                }
            }, 100)
        }
    }, [isTimelineOpen])

    // 멤버·카테고리 최초 1회 로딩
    useEffect(() => {
        async function fetchStaticData() {
            try {
                const [membersData, categoriesData] = await Promise.all([getMembers(), getCategories()])
                setMembers(membersData)
                setCategories(categoriesData)
            } catch (e) {
                console.error('Error fetching static data:', e)
            }
        }
        fetchStaticData()
    }, [])

    useEffect(() => {
        async function fetchData() {
            setLoading(true)
            try {
                const pad = (n: number) => String(n).padStart(2, '0')
                const startOfMonth = `${currentYear}-${pad(currentMonth + 1)}-01`
                const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate()
                const endOfMonth = `${currentYear}-${pad(currentMonth + 1)}-${pad(lastDay)}`

                const data = await getTransactions(startOfMonth, endOfMonth)
                setTransactions(data)
            } catch (error) {
                console.error('Error fetching transactions:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [currentYear, currentMonth])

    useEffect(() => {
        const monthNum = currentMonth + 1
        document.title = `${currentYear}년 ${monthNum}월 내역 | 머니투게더`
    }, [currentYear, currentMonth])

    const goToPrevMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11)
            setCurrentYear(currentYear - 1)
        } else {
            setCurrentMonth(currentMonth - 1)
        }
    }

    const goToNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0)
            setCurrentYear(currentYear + 1)
        } else {
            setCurrentMonth(currentMonth + 1)
        }
    }

    const selectDate = (year: number, month: number) => {
        setCurrentYear(year)
        setCurrentMonth(month - 1) // month는 1-12, currentMonth는 0-11
        setIsTimelineOpen(false)
    }

    // 필터 적용된 거래 내역
    const filteredTransactions = transactions.filter((tx) => {
        if (filterMember) {
            const member = members.find((m) => m.id === filterMember)
            if (tx.memberName !== member?.name) return false
        }
        if (filterCategoryGroup && tx.transactionType !== filterCategoryGroup) return false
        if (filterCategory && tx.category !== filterCategory) return false
        return true
    })

    // 활성 필터 개수
    const activeFilterCount = [filterMember, filterCategoryGroup, filterCategory].filter(Boolean).length

    const groupedTransactions = groupByDate(filteredTransactions)
    const months = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"]
    const timeline = generateTimeline()

    // 요약 카드: 유형 필터가 있으면 그 유형 기준, 없으면 지출 기준.
    // 멤버/카테고리 필터도 합계에 반영되도록 filteredTransactions에서 집계한다.
    const summaryType: TransactionType = filterCategoryGroup ?? 'expense'
    const summaryTypeLabel = ({ expense: '지출', income: '수입', savings: '저축', investment: '투자' } as Record<TransactionType, string>)[summaryType]
    const summaryColor = ({ expense: 'text-[#0047AB]', income: 'text-green-600', savings: 'text-blue-600', investment: 'text-purple-600' } as Record<TransactionType, string>)[summaryType]
    const totalAmount = filteredTransactions
        .filter(t => t.transactionType === summaryType)
        .reduce((sum, transaction) => sum + transaction.amount, 0)

    // Animated Counter Component
    const AnimatedCounter = ({ value }: { value: number }) => {
        const [displayValue, setDisplayValue] = useState(0)

        useEffect(() => {
            const duration = 800 // ms
            const steps = 60
            const stepValue = value / steps
            const stepDuration = duration / steps
            let currentStep = 0

            const timer = setInterval(() => {
                currentStep++
                if (currentStep <= steps) {
                    setDisplayValue(Math.floor(stepValue * currentStep))
                } else {
                    setDisplayValue(value)
                    clearInterval(timer)
                }
            }, stepDuration)

            return () => clearInterval(timer)
        }, [value])

        return <>{displayValue.toLocaleString()}</>
    }

    if (loading) {
        return <HistorySkeleton />
    }

    return (
        <div className="min-h-screen bg-[#F5F5F7] pb-24">
            {/* Header with Month Navigation */}
            <div className="sticky top-0 z-40 bg-[#F5F5F7]/80 backdrop-blur-xl border-b border-gray-200/30">
                <div className="px-5 pt-12 pb-3 flex items-center justify-between">
                    <button
                        onClick={goToPrevMonth}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white active:scale-95 transition-all"
                    >
                        <ChevronLeft className="w-5 h-5 text-gray-500" />
                    </button>

                    <button
                        onClick={() => setIsTimelineOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl hover:bg-white active:scale-95 transition-all"
                    >
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <span className="text-base font-semibold text-gray-900 tracking-tight">
                            {currentYear}년 {months[currentMonth]}
                        </span>
                    </button>

                    <button
                        onClick={goToNextMonth}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white active:scale-95 transition-all"
                    >
                        <ChevronRight className="w-5 h-5 text-gray-500" />
                    </button>
                </div>
            </div>

            {/* Total Spending Summary */}
            <div className="px-5 pt-6 pb-2">
                <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="bg-white rounded-2xl shadow-sm p-6 border border-gray-100/50"
                >
                    <p className="text-sm text-gray-500 mb-2 font-medium">
                        이번 달 총 {summaryTypeLabel}
                        {(filterMember || filterCategory) && (
                            <span className="ml-1.5 text-xs text-gray-400 font-normal">· 필터 적용</span>
                        )}
                    </p>
                    <p className={`text-3xl font-bold tracking-tight ${summaryColor}`}>
                        <AnimatedCounter value={totalAmount} />원
                    </p>
                </motion.div>

                <CardImportReviewNotice />

                {/* View Toggle & Filter Buttons */}
                <div className="flex justify-end items-center gap-2 mt-3">
                    {/* 필터 버튼 */}
                    <div className="relative">
                        <button
                            onClick={() => setIsFilterOpen(true)}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm border border-gray-100/50 active:scale-95 transition-transform hover:bg-gray-50 ${activeFilterCount > 0 ? 'bg-[#0047AB]' : 'bg-white'
                                }`}
                        >
                            <SlidersHorizontal className={`w-5 h-5 ${activeFilterCount > 0 ? 'text-white' : 'text-gray-600'}`} />
                        </button>
                        {activeFilterCount > 0 && (
                            <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                                {activeFilterCount}
                            </span>
                        )}
                    </div>

                    {/* 보기 타입 토글 */}
                    <button
                        onClick={() => setViewType(viewType === 'list' ? 'calendar' : 'list')}
                        className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm border border-gray-100/50 active:scale-95 transition-transform hover:bg-gray-50"
                    >
                        {viewType === 'list' ? (
                            <Calendar className="w-5 h-5 text-gray-600" />
                        ) : (
                            <List className="w-5 h-5 text-gray-600" />
                        )}
                    </button>
                </div>

                {/* 활성 필터 칩 */}
                {activeFilterCount > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                        {filterMember && (() => {
                            const member = members.find(m => m.id === filterMember)
                            return member ? (
                                <span className="flex items-center gap-1.5 bg-[#0047AB]/10 text-[#0047AB] text-xs font-semibold px-3 py-1.5 rounded-full">
                                    {member.name}
                                    <button onClick={() => setFilterMember(null)} className="hover:text-blue-900">
                                        <X className="w-3 h-3" />
                                    </button>
                                </span>
                            ) : null
                        })()}
                        {filterCategoryGroup && (
                            <span className="flex items-center gap-1.5 bg-gray-100 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-full">
                                {({ expense: '지출', income: '수입', savings: '저축', investment: '투자' } as Record<string, string>)[filterCategoryGroup]}
                                <button onClick={() => setFilterCategoryGroup(null)} className="hover:text-gray-900">
                                    <X className="w-3 h-3" />
                                </button>
                            </span>
                        )}
                        {filterCategory && (
                            <span className="flex items-center gap-1.5 bg-gray-100 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-full">
                                {filterCategory}
                                <button onClick={() => setFilterCategory(null)} className="hover:text-gray-900">
                                    <X className="w-3 h-3" />
                                </button>
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* Content Area - List or Calendar View */}
            <div className="px-5 pt-4">
                {viewType === 'list' ? (
                    // List View (existing)
                    groupedTransactions.length === 0 ? (
                        <div className="text-center py-20">
                            <p className="text-gray-400 text-sm">이번 달 거래 내역이 없습니다</p>
                        </div>
                    ) : (
                        groupedTransactions.map(({ date, items, total, totalIncome }) => (
                            <div key={date} className="mb-6">
                                {/* Date Header */}
                                <div className="sticky top-[72px] bg-[#F5F5F7]/90 backdrop-blur-sm py-2 -mx-5 px-5 flex items-center justify-between">
                                    <p className="text-sm font-medium text-gray-500">
                                        {formatDateHeader(date)}
                                    </p>
                                    <div className="flex items-center gap-2">
                                        {totalIncome > 0 && (
                                            <span className="text-xs font-semibold text-emerald-500">
                                                +{totalIncome.toLocaleString()}
                                            </span>
                                        )}
                                        {total !== 0 && (
                                            <span className="text-xs font-semibold text-red-500">
                                                {total < 0 ? '+' : '-'}{Math.abs(total).toLocaleString()}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Items */}
                                <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                                    {items.map((item, index) => {
                                        const Icon = iconMap[item.category] || MoreHorizontal
                                        const colorClass = colorMap[item.category] || 'bg-gray-100 text-gray-600'

                                        return (
                                            <Link
                                                key={item.id}
                                                href={`/history/${item.id}`}
                                                className={`px-4 py-4 flex items-center gap-4 active:bg-gray-50 hover:bg-gray-50/50 transition-colors cursor-pointer ${index !== items.length - 1 ? "border-b border-gray-100" : ""
                                                    }`}
                                            >
                                                {/* Category Icon */}
                                                <div className={`w-11 h-11 rounded-full ${colorClass} flex items-center justify-center flex-shrink-0`}>
                                                    <Icon className="w-5 h-5" />
                                                </div>

                                                {/* Description */}
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-medium text-gray-900 text-[15px] truncate flex items-center gap-1">
                                                        <span>{item.payee}</span>
                                                        <span className="text-xs text-gray-400">· {item.memberName}</span>
                                                    </p>
                                                    {item.description && (
                                                        <p className="text-xs text-gray-400 mt-0.5 truncate">
                                                            {item.description}
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Amount */}
                                                <p className="font-bold text-gray-900 text-base flex-shrink-0">
                                                    {item.amount.toLocaleString()}원
                                                </p>
                                            </Link>
                                        )
                                    })}
                                </div>
                            </div>
                        ))
                    )
                ) : (
                    // Calendar View
                    <div className="pb-4">
                        {/* Week Days Header */}
                        <div className="grid grid-cols-7 gap-1 mb-2">
                            {['일', '월', '화', '수', '목', '금', '토'].map((day, idx) => (
                                <div key={day} className={`text-center text-xs font-medium py-2 ${idx === 0 ? 'text-red-500' : idx === 6 ? 'text-blue-500' : 'text-gray-500'
                                    }`}>
                                    {day}
                                </div>
                            ))}
                        </div>

                        {/* Calendar Grid */}
                        <div className="grid grid-cols-7 gap-1">
                            {(() => {
                                const dailySpending = getDailySpending(transactions)
                                const firstDay = new Date(currentYear, currentMonth, 1).getDay()
                                const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate()
                                const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate()
                                const calendarDays = []

                                // Previous month days
                                for (let i = firstDay - 1; i >= 0; i--) {
                                    const date = prevMonthDays - i
                                    calendarDays.push({
                                        date,
                                        month: 'prev',
                                        fullDate: new Date(currentYear, currentMonth - 1, date),
                                        dateKey: '',
                                        spending: 0
                                    })
                                }

                                // Current month days
                                for (let i = 1; i <= daysInMonth; i++) {
                                    const dateKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`
                                    calendarDays.push({
                                        date: i,
                                        month: 'current',
                                        fullDate: new Date(currentYear, currentMonth, i),
                                        dateKey,
                                        spending: dailySpending[dateKey] || 0
                                    })
                                }

                                // Next month days
                                const remainingDays = 42 - calendarDays.length
                                for (let i = 1; i <= remainingDays; i++) {
                                    calendarDays.push({
                                        date: i,
                                        month: 'next',
                                        fullDate: new Date(currentYear, currentMonth + 1, i),
                                        dateKey: '',
                                        spending: 0
                                    })
                                }

                                return calendarDays.map((day, idx) => (
                                    <div
                                        key={idx}
                                        onClick={() => day.month === 'current' && day.spending !== 0 && setSelectedDate(day.dateKey)}
                                        className={`
                                            aspect-square p-2 rounded-lg flex flex-col items-center justify-center
                                            ${day.month === 'current' ? 'bg-white' : 'bg-transparent'}
                                            ${day.spending !== 0 ? 'cursor-pointer hover:ring-2 ring-[#0047AB]' : ''}
                                            transition-all
                                        `}
                                    >
                                        <div className={`text-sm font-medium ${day.month === 'current' ? 'text-gray-900' : 'text-gray-400'
                                            }`}>
                                            {day.date}
                                        </div>
                                        {day.spending !== 0 && (
                                            <div className="text-[10px] font-semibold text-red-500 mt-1">
                                                {day.spending < 0 ? '+' : '-'}{Math.abs(day.spending).toLocaleString()}
                                            </div>
                                        )}
                                    </div>
                                ))
                            })()}
                        </div>
                    </div>
                )}
            </div>

            {/* Unified Timeline Scroll Modal */}
            <AnimatePresence>
                {isTimelineOpen && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50"
                            onClick={() => setIsTimelineOpen(false)}
                        />

                        {/* Timeline Modal */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                            className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 max-w-md mx-auto"
                        >
                            <div className="bg-white/90 backdrop-blur-2xl rounded-3xl shadow-2xl border border-gray-200/50 overflow-hidden">
                                {/* Header */}
                                <div className="px-6 py-4 border-b border-gray-200/50">
                                    <h2 className="text-lg font-semibold text-gray-900">날짜 선택</h2>
                                </div>

                                {/* Scrollable Timeline */}
                                <div className="max-h-[400px] overflow-y-auto overscroll-contain">
                                    <div className="px-3 py-2">
                                        {timeline.map((item, index) => {
                                            const isSelected = item.year === currentYear && item.month === currentMonth + 1
                                            return (
                                                <motion.button
                                                    key={`${item.year}-${item.month}`}
                                                    id={isSelected ? 'selected-date' : undefined}
                                                    initial={{ opacity: 0, x: -10 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    transition={{ delay: index * 0.005 }}
                                                    onClick={() => selectDate(item.year, item.month)}
                                                    className={`w-full text-left px-5 py-3.5 mb-1 rounded-xl transition-all duration-200 active:scale-[0.98] ${isSelected
                                                        ? 'bg-[#0047AB] text-white shadow-lg shadow-blue-900/25'
                                                        : 'hover:bg-gray-100 text-gray-700'
                                                        }`}
                                                >
                                                    <span className={`text-[15px] font-semibold ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                                                        {item.label}
                                                    </span>
                                                </motion.button>
                                            )
                                        })}
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Floating Action Button */}
            <Link
                href="/add"
                className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-50 w-14 h-14 bg-[#0047AB] text-white rounded-2xl shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
            >
                <Plus className="w-6 h-6" />
            </Link>

            {/* Date Detail Modal for Calendar View */}
            {selectedDate && (
                <div className="fixed inset-0 z-50 flex items-end">
                    <div
                        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
                        onClick={() => setSelectedDate(null)}
                    />

                    <motion.div
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        className="relative bg-white rounded-t-3xl p-6 w-full max-w-md mx-auto max-h-[70vh] overflow-auto"
                    >
                        <h3 className="text-lg font-semibold mb-4 text-gray-900">
                            {formatDateHeader(selectedDate)}
                        </h3>

                        {/* Transaction items for selected date */}
                        <div className="space-y-3">
                            {transactions
                                .filter(tx => tx.rawDate === selectedDate)
                                .map(item => {
                                    const Icon = iconMap[item.category] || MoreHorizontal
                                    const colorClass = colorMap[item.category] || 'bg-gray-100 text-gray-600'

                                    return (
                                        <Link
                                            key={item.id}
                                            href={`/history/${item.id}`}
                                            className="flex items-center gap-4 p-4 bg-white rounded-xl border border-gray-100 hover:bg-gray-50 active:bg-gray-100 transition-colors"
                                        >
                                            <div className={`w-11 h-11 rounded-full ${colorClass} flex items-center justify-center flex-shrink-0`}>
                                                <Icon className="w-5 h-5" />
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <p className="font-medium text-gray-900 text-[15px] truncate flex items-center gap-1">
                                                    <span>{item.payee}</span>
                                                    <span className="text-xs text-gray-400">· {item.memberName}</span>
                                                </p>
                                                {item.description && (
                                                    <p className="text-sm text-gray-500 truncate">{item.description}</p>
                                                )}
                                            </div>

                                            <p className="font-bold text-gray-900 text-base flex-shrink-0">
                                                {item.amount.toLocaleString()}원
                                            </p>
                                        </Link>
                                    )
                                })}
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Filter Modal */}
            <FilterModal
                isOpen={isFilterOpen}
                onClose={() => setIsFilterOpen(false)}
                members={members}
                categories={categories}
                transactions={transactions}
                filterMember={filterMember}
                filterCategoryGroup={filterCategoryGroup}
                filterCategory={filterCategory}
                onApply={(member, group, category) => {
                    setFilterMember(member)
                    setFilterCategoryGroup(group)
                    setFilterCategory(category)
                }}
            />

            {/* Bottom Navigation */}
            <div className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-gray-200/50 px-6 pb-safe">
                <div className="flex items-center justify-around h-20">
                    <Link href="/dashboard" className="flex flex-col items-center gap-1 group">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center group-active:scale-95 transition-transform">
                            <Home className="w-5 h-5 text-gray-400" />
                        </div>
                        <span className="text-[11px] font-medium text-gray-400">홈</span>
                    </Link>
                    <Link href="/stats" className="flex flex-col items-center gap-1 group">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center group-active:scale-95 transition-transform">
                            <TrendingUp className="w-5 h-5 text-gray-400" />
                        </div>
                        <span className="text-[11px] font-medium text-gray-400">통계</span>
                    </Link>
                    <Link href="/history" className="flex flex-col items-center gap-1 group">
                        <div className="w-10 h-10 rounded-xl bg-[#0047AB]/10 flex items-center justify-center group-active:scale-95 transition-transform">
                            <CreditCard className="w-5 h-5 text-[#0047AB]" />
                        </div>
                        <span className="text-[11px] font-medium text-[#0047AB]">내역</span>
                    </Link>
                    <Link href="/profile" className="flex flex-col items-center gap-1 group">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center group-active:scale-95 transition-transform">
                            <User className="w-5 h-5 text-gray-400" />
                        </div>
                        <span className="text-[11px] font-medium text-gray-400">마이</span>
                    </Link>
                </div>
            </div>
        </div>
    )
}

function HistorySkeleton() {
    return (
        <div role="status" aria-label="불러오는 중" className="min-h-screen bg-[#F5F5F7] pb-24">
            <div className="border-b border-gray-200/30 px-5 pt-12 pb-3 flex items-center justify-between">
                <Skeleton className="w-8 h-8 rounded-full" />
                <Skeleton className="h-10 w-32 rounded-xl" />
                <Skeleton className="w-8 h-8 rounded-full" />
            </div>

            <div className="px-5 pt-6 pb-2">
                <div className="bg-white rounded-2xl shadow-sm p-6 border border-gray-100/50">
                    <Skeleton className="h-5 w-28 mb-2" />
                    <Skeleton className="h-9 w-44" />
                </div>
                <div className="flex justify-end gap-2 mt-3">
                    <Skeleton className="w-10 h-10 rounded-xl" />
                    <Skeleton className="w-10 h-10 rounded-xl" />
                </div>
            </div>

            <div className="px-5 pt-4">
                {[2, 3].map((rows) => (
                    <div key={rows} className="mb-6">
                        <div className="py-2">
                            <Skeleton className="h-5 w-24" />
                        </div>
                        <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
                            {Array.from({ length: rows }, (_, i) => (
                                <div key={i} className="px-4 py-4 flex items-center gap-4">
                                    <Skeleton className="w-11 h-11 rounded-full" />
                                    <div className="flex-1">
                                        <Skeleton className="h-5 w-32" />
                                    </div>
                                    <Skeleton className="h-6 w-20" />
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

export default function HistoryPage() {
    return (
        <Suspense fallback={<HistorySkeleton />}>
            <HistoryContent />
        </Suspense>
    )
}
