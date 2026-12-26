"use client"

import { AmountInput } from "@/components/entry/amount-input"
import { CalendarDatePicker } from "@/components/entry/calendar-date-picker"
import { EntryFormSkeleton } from "@/components/entry/entry-form-skeleton"
import { MemberSelector } from "@/components/entry/member-selector"
import { NumberKeypad } from "@/components/entry/number-keypad"
import { isAutoImported } from "@/lib/supabase/card-import"
import { addFrequentTransaction, deleteTransaction, updateTransaction } from "@/lib/supabase/mutations"
import { getCategories, getMembers, getSingleTransaction } from "@/lib/supabase/queries"
import type { Category, Member, TransactionType } from "@/types/database"
import { Baby, Banknote, BarChart2, Bitcoin, Briefcase, Building, Building2, Calendar, Car, ChevronDown, ChevronLeft, CircleDollarSign, Coffee, Gamepad2, Gift, GraduationCap, Heart, Home, Hospital, Hotel, Landmark, MoreHorizontal, PiggyBank, Plane, RotateCcw, Shield, Shirt, ShoppingBasket, Theater, TrendingUp, Utensils, X, ShieldCheck, Smartphone, Repeat, Receipt } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

// 카테고리 이름별 아이콘 매핑
const iconMap: Record<string, any> = {
    '식비': Utensils,
    '교통': Car,
    '카페': Coffee,
    '생활': ShoppingBasket,
    '주거': Home,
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

// 카테고리 이름별 색상 클래스 매핑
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

export default function TransactionDetailPage() {
    const router = useRouter()
    const params = useParams()
    const transactionId = params.id as string

    const [amount, setAmount] = useState("")
    const [isCancel, setIsCancel] = useState(false) // 마이너스 금액인 결제 취소 내역
    const [transactionType, setTransactionType] = useState<TransactionType>('expense')
    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
    const [payee, setPayee] = useState("")
    const [description, setDescription] = useState("")
    const [selectedDate, setSelectedDate] = useState(new Date())
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)
    const [isCategoryOpen, setIsCategoryOpen] = useState(false)
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
    const [categories, setCategories] = useState<Category[]>([])
    const [members, setMembers] = useState<Member[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [saveAsTemplate, setSaveAsTemplate] = useState(false)
    const [autoImported, setAutoImported] = useState(false)
    // 기본은 네이티브 키보드 입력, 토글 시 커스텀 키패드 표시
    const [keypadVisible, setKeypadVisible] = useState(false)

    useEffect(() => {
        async function fetchData() {
            try {
                const [categoriesData, membersData, transactionData, autoImportedData] = await Promise.all([
                    getCategories(),
                    getMembers(),
                    getSingleTransaction(transactionId),
                    isAutoImported(transactionId),
                ])

                setCategories(categoriesData)
                setMembers(membersData)
                setAutoImported(autoImportedData)

                if (transactionData) {
                    // 기존 데이터로 폼 미리 읽기
                    setAmount(String(Math.abs(transactionData.amount)))
                    setIsCancel(transactionData.amount < 0)
                    setSelectedCategory(transactionData.category_id)
                    setPayee(transactionData.payee ?? '')
                    setDescription(transactionData.description ?? '')
                    setSelectedDate(new Date(transactionData.date))
                    setTransactionType((transactionData as any).transaction_type ?? 'expense')

                    // 멤버 정보로 selectedMemberId 설정
                    if (membersData && membersData.length > 0) {
                        const member = membersData.find((m: Member) => m.id === transactionData.member_id)
                        if (member) {
                            setSelectedMemberId(member.id)
                        }
                    }
                } else {
                    // 거래를 찾을 수 없는 경우
                    alert('거래 내역을 찾을 수 없습니다.')
                    router.push('/history')
                }
            } catch (error) {
                console.error('Error fetching data:', error)
                alert('데이터를 불러오는 중 오류가 발생했습니다.')
                router.push('/history')
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [transactionId, router])

    // 유형별 카테고리 필터
    const TYPE_CATEGORY_NAMES: Record<TransactionType, string[]> = {
        expense: ['식비', '교통', '카페', '생활', '주거', '병원', '건강', '여가', '여행', '의복/미용', '자동차', '문화/여가', '여행/숙박', '경조사', '교육', '육아', '선물', '보험', '통신', '구독', '세금/공과금', '기타'],
        income: ['급여', '부업', '이자', '기타수입'],
        savings: ['적금', '청약', '비상금'],
        investment: ['주식', '펀드', '부동산', '코인'],
    }
    const filteredCategories = categories.filter(c => TYPE_CATEGORY_NAMES[transactionType].includes(c.name))

    const selectedCategoryData = filteredCategories.find((c) => c.id === selectedCategory)

    const formatDate = (date: Date) => {
        const year = date.getFullYear()
        const month = date.getMonth() + 1
        const day = date.getDate()
        return `${year}년 ${month}월 ${day}일`
    }

    const formatDateForDB = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const handleKeyPress = (key: string) => {
        if (key === "delete") {
            setAmount((prev) => prev.slice(0, -1))
        } else if (amount.length < 10) {
            setAmount((prev) => prev + key)
        }
    }

    const handleSave = async () => {
        if (!amount || !selectedCategory) return

        setSaving(true)
        try {
            if (!selectedMemberId) {
                throw new Error('멤버를 선택해주세요')
            }

            await updateTransaction(transactionId, {
                amount: isCancel ? -Number(amount) : Number(amount),
                category_id: selectedCategory,
                member_id: selectedMemberId,
                payee: payee,
                description: description.trim() || null,
                date: formatDateForDB(selectedDate),
                transaction_type: transactionType,
            })

            // 자주 쓰는 내역으로 저장 체크된 경우
            if (saveAsTemplate) {
                const result = await addFrequentTransaction({
                    transaction_type: transactionType,
                    category_id: selectedCategory,
                    payee: payee,
                    description: description.trim() || null,
                    amount: amount ? Number(amount) : null,
                })
                if (!result.success && result.error) {
                    alert(result.error)
                }
            }

            router.push('/history')
        } catch (error) {
            console.error('Error updating transaction:', error)
            alert('거래 수정에 실패했습니다. 다시 시도해주세요.')
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async () => {
        setDeleting(true)
        try {
            await deleteTransaction(transactionId)
            router.push('/history')
        } catch (error) {
            console.error('Error deleting transaction:', error)
            alert('거래 삭제에 실패했습니다. 다시 시도해주세요.')
            setDeleting(false)
        }
    }

    const handleSelectCategory = (categoryId: string) => {
        setSelectedCategory(categoryId)
        setIsCategoryOpen(false)
    }

    const isValid = amount.length > 0 && selectedCategory !== null && payee.trim().length > 0 && !saving

    if (loading) {
        return <EntryFormSkeleton title="내역 수정" />
    }

    return (
        <div className="min-h-screen bg-[#F5F5F7] flex flex-col max-w-md mx-auto">
            {/* Header - 패딩 조정 */}
            <header className="flex items-center justify-between px-4 pt-2 pb-2">
                <button
                    type="button"
                    onClick={() => router.back()}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/80 backdrop-blur-sm shadow-sm active:scale-95 transition-transform"
                >
                    <ChevronLeft className="w-5 h-5 text-gray-900" />
                </button>
                <h1 className="text-lg font-semibold text-gray-900">내역 수정</h1>
                <button
                    type="button"
                    onClick={() => {
                        setAmount("")
                        setDescription("")
                    }}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white/80 backdrop-blur-sm shadow-sm active:scale-95 transition-transform"
                >
                    <RotateCcw className="w-5 h-5 text-gray-500" />
                </button>
            </header>

            {/* Transaction Type Tabs */}
            <div className="px-6 pb-3 flex-shrink-0">
                <div className="grid grid-cols-4 gap-1 bg-white rounded-2xl p-1 shadow-sm">
                    {([
                        { type: 'expense' as TransactionType, label: '지출', color: 'text-red-600', bg: 'bg-red-50' },
                        { type: 'income' as TransactionType, label: '수입', color: 'text-green-600', bg: 'bg-green-50' },
                        { type: 'savings' as TransactionType, label: '저축', color: 'text-blue-600', bg: 'bg-blue-50' },
                        { type: 'investment' as TransactionType, label: '투자', color: 'text-purple-600', bg: 'bg-purple-50' },
                    ]).map(({ type, label, color, bg }) => (
                        <button
                            key={type}
                            onClick={() => { setTransactionType(type); setSelectedCategory(null) }}
                            className={`py-2 rounded-xl text-sm font-semibold transition-all ${transactionType === type ? `${bg} ${color}` : 'text-gray-400'
                                }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Amount Display */}
            <div className="py-4 flex-shrink-0">
                <AmountInput
                    amount={amount}
                    negative={isCancel}
                    onAmountChange={setAmount}
                    keypadVisible={keypadVisible}
                    onToggleKeypad={() => setKeypadVisible((v) => !v)}
                />
                {autoImported && (
                    <p className="mt-1 text-center text-xs text-gray-500">카드 결제로 자동 등록된 내역</p>
                )}
            </div>

            {/* Member Selection */}
            <div className="px-6 pb-4 flex-shrink-0">
                <MemberSelector
                    members={members}
                    selectedMemberId={selectedMemberId}
                    onSelect={setSelectedMemberId}
                />
            </div>

            {/* Category & Date & Description */}
            <div className="px-6 pb-4 flex-shrink-0 space-y-3">
                {/* Date Picker - Apple Style */}
                <button
                    type="button"
                    onClick={() => setIsDatePickerOpen(true)}
                    className="w-full bg-white rounded-2xl py-2 px-4 shadow-sm flex items-center justify-between active:scale-[0.98] transition-transform"
                >
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                            <Calendar className="w-5 h-5 text-blue-600" />
                        </div>
                        <span className="font-medium text-gray-900">{formatDate(selectedDate)}</span>
                    </div>
                    <ChevronDown className="w-5 h-5 text-gray-500" />
                </button>

                {/* Category Button */}
                <button
                    type="button"
                    onClick={() => setIsCategoryOpen(true)}
                    className="w-full bg-white rounded-2xl py-2 px-4 shadow-sm flex items-center justify-between active:scale-[0.98] transition-transform"
                >
                    <div className="flex items-center gap-3">
                        {selectedCategoryData ? (
                            <>
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colorMap[selectedCategoryData.name] || 'bg-gray-100 text-gray-600'}`}>
                                    {(() => {
                                        const Icon = iconMap[selectedCategoryData.name] || MoreHorizontal
                                        return <Icon className="w-5 h-5" />
                                    })()}
                                </div>
                                <span className="font-medium text-gray-900">{selectedCategoryData.name}</span>
                            </>
                        ) : (
                            <>
                                <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                                    <MoreHorizontal className="w-5 h-5 text-gray-500" />
                                </div>
                                <span className="font-medium text-gray-500">카테고리 선택</span>
                            </>
                        )}
                    </div>
                    <ChevronDown className="w-5 h-5 text-gray-500" />
                </button>

                {/* Payee Input (지출처 - 필수) */}
                <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-4 pt-3 pb-1">
                        <span className="text-[10px] font-semibold text-[#0047AB] uppercase tracking-wider">지출처 <span className="text-red-500">*</span></span>
                    </div>
                    <input
                        type="text"
                        value={payee}
                        onChange={(e) => setPayee(e.target.value)}
                        placeholder="어디서 사용했나요? (예: 스타벅스)"
                        className="w-full bg-transparent text-gray-900 placeholder:text-gray-400 outline-none text-sm px-4 pb-3"
                    />
                </div>

                {/* Description Input (메모 - 선택) */}
                <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-4 pt-3 pb-1">
                        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">메모 <span className="text-gray-300">(선택)</span></span>
                    </div>
                    <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="추가 메모를 입력하세요"
                        className="w-full bg-transparent text-gray-900 placeholder:text-gray-400 outline-none text-sm px-4 pb-3"
                    />
                </div>

                {/* 자주 쓰는 내역으로 저장 체크박스 */}
                <label className="flex items-center gap-3 px-1 cursor-pointer group">
                    <div
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all flex-shrink-0 ${saveAsTemplate
                                ? 'bg-[#0047AB] border-[#0047AB]'
                                : 'border-gray-300 group-active:border-gray-400'
                            }`}
                        onClick={() => setSaveAsTemplate(prev => !prev)}
                    >
                        {saveAsTemplate && (
                            <svg className="w-3 h-3 text-white" fill="none" strokeWidth={2.5} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                            </svg>
                        )}
                    </div>
                    <span
                        className="text-sm text-gray-600 font-medium select-none"
                        onClick={() => setSaveAsTemplate(prev => !prev)}
                    >
                        자주 쓰는 내역으로 저장
                    </span>
                </label>
            </div>

            {/* Number Keypad */}
            <NumberKeypad
                onKeyPress={handleKeyPress}
                onSave={handleSave}
                isValid={isValid}
                className="mt-auto"
                showDelete={true}
                onDelete={() => setIsDeleteDialogOpen(true)}
                showKeys={keypadVisible}
            />

            {/* Date Picker Modal - Calendar Style */}
            {isDatePickerOpen && (
                <CalendarDatePicker
                    selectedDate={selectedDate}
                    onDateSelect={(date) => {
                        setSelectedDate(date)
                        setIsDatePickerOpen(false)
                    }}
                    onClose={() => setIsDatePickerOpen(false)}
                />
            )}

            {/* Category Modal */}
            {isCategoryOpen && (
                <div className="fixed inset-0 z-50">
                    <div
                        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
                        onClick={() => setIsCategoryOpen(false)}
                    />

                    <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-[2rem] p-6 pb-10 max-w-md mx-auto">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-lg font-semibold text-gray-900">카테고리 선택</h2>
                            <button
                                type="button"
                                onClick={() => setIsCategoryOpen(false)}
                                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center active:scale-95 transition-transform"
                            >
                                <X className="w-4 h-4 text-gray-500" />
                            </button>
                        </div>

                        <div className="grid grid-cols-4 gap-3">
                            {filteredCategories.map((category) => {
                                const Icon = iconMap[category.name] || MoreHorizontal
                                const colorClass = colorMap[category.name] || 'bg-gray-100 text-gray-600'
                                const isSelected = selectedCategory === category.id

                                return (
                                    <button
                                        key={category.id}
                                        type="button"
                                        onClick={() => handleSelectCategory(category.id)}
                                        className={`flex flex-col items-center gap-2 p-3 rounded-2xl transition-all duration-200 active:scale-95 ${isSelected
                                            ? "bg-[#0047AB] shadow-lg shadow-blue-900/25"
                                            : "bg-gray-50 hover:bg-gray-100"
                                            }`}
                                    >
                                        <div
                                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${isSelected ? "bg-white/20" : colorClass
                                                }`}
                                        >
                                            <Icon className={`w-5 h-5 ${isSelected ? "text-white" : ""}`} />
                                        </div>
                                        <span className={`text-xs font-medium ${isSelected ? "text-white" : "text-gray-900"}`}>
                                            {category.name}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Dialog - Apple Style */}
            {isDeleteDialogOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
                        onClick={() => setIsDeleteDialogOpen(false)}
                    />

                    <div className="relative bg-white/95 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-xs overflow-hidden">
                        <div className="px-6 pt-8 pb-6 text-center">
                            <h3 className="text-lg font-semibold text-gray-900 mb-2">정말 삭제할까요?</h3>
                            <p className="text-sm text-gray-500">이 작업은 되돌릴 수 없습니다.</p>
                        </div>

                        <div className="border-t border-gray-200/50">
                            <button
                                onClick={handleDelete}
                                disabled={deleting}
                                className="w-full py-4 text-red-600 font-semibold active:bg-gray-50 transition-colors disabled:opacity-50"
                            >
                                {deleting ? '삭제 중...' : '삭제'}
                            </button>
                        </div>

                        <div className="border-t border-gray-200/50">
                            <button
                                onClick={() => setIsDeleteDialogOpen(false)}
                                disabled={deleting}
                                className="w-full py-4 text-[#0047AB] font-semibold active:bg-gray-50 transition-colors disabled:opacity-50"
                            >
                                취소
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Saving Overlay */}
            {saving && (
                <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
                    <div className="bg-white rounded-2xl p-6 shadow-lg">
                        <div className="text-gray-900">저장 중...</div>
                    </div>
                </div>
            )}
        </div>
    )
}
