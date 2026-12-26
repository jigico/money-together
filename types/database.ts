// Database Types - Structured for Supabase v2
export type TransactionType = 'expense' | 'income' | 'savings' | 'investment'
export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[]

export interface Database {
    public: {
        Tables: {
            groups: {
                Row: Group
                Insert: Omit<Group, 'id' | 'created_at' | 'invite_code'>
                Update: Partial<Omit<Group, 'id' | 'created_at' | 'invite_code'>>
                Relationships: []
            }
            transactions: {
                Row: Transaction
                Insert: {
                    group_id: string
                    amount: number
                    category_id: string
                    member_id: string
                    payee: string
                    description?: string | null
                    date: string
                }
                Update: Partial<{
                    group_id: string
                    amount: number
                    category_id: string
                    member_id: string
                    payee: string
                    description: string | null
                    date: string
                }>
                Relationships: [
                    {
                        foreignKeyName: "transactions_category_id_fkey"
                        columns: ["category_id"]
                        referencedRelation: "categories"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "transactions_group_id_fkey"
                        columns: ["group_id"]
                        referencedRelation: "groups"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "transactions_member_id_fkey"
                        columns: ["member_id"]
                        referencedRelation: "members"
                        referencedColumns: ["id"]
                    }
                ]
            }
            categories: {
                Row: Category
                Insert: Omit<Category, 'id'>
                Update: Partial<Omit<Category, 'id'>>
                Relationships: []
            }
            frequent_transactions: {
                Row: FrequentTransaction
                Insert: Omit<FrequentTransaction, 'id' | 'created_at' | 'usage_count'>
                Update: Partial<Omit<FrequentTransaction, 'id' | 'created_at'>>
                Relationships: [
                    {
                        foreignKeyName: "frequent_transactions_group_id_fkey"
                        columns: ["group_id"]
                        referencedRelation: "groups"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "frequent_transactions_category_id_fkey"
                        columns: ["category_id"]
                        referencedRelation: "categories"
                        referencedColumns: ["id"]
                    }
                ]
            }
            members: {
                Row: Member
                Insert: Omit<Member, 'id'>
                Update: Partial<Omit<Member, 'id'>>
                Relationships: [
                    {
                        foreignKeyName: "members_group_id_fkey"
                        columns: ["group_id"]
                        referencedRelation: "groups"
                        referencedColumns: ["id"]
                    }
                ]
            }
        }
        Views: Record<string, never>
        Functions: Record<string, never>
        Enums: Record<string, never>
        CompositeTypes: Record<string, never>
    }
}


// Group Type (부부/가구 그룹)
export interface Group {
    id: string
    name: string
    invite_code: string  // 그룹 초대 코드
    created_at: string
}

// Transaction Type
export interface Transaction {
    id: string
    group_id: string
    amount: number
    category_id: string
    member_id: string
    payee: string
    description: string | null
    created_at: string
    date: string
    transaction_type: TransactionType
}

// Category Type
export interface Category {
    id: string
    name: string
    icon: string
    color: string
    is_system: boolean
}

/** 자동 등록하지 못해 직접 확인해야 하는 카드 결제 */
export interface CardImportReview {
    id: string
    reason: 'unreadable' | 'duplicate' | 'cancel'
    source: string
    raw_text: string
    amount: number | null
    payee: string | null
    used_on: string | null
    received_at: string
}

// FrequentTransaction Type (자주 쓰는 내역 템플릿)
export interface FrequentTransaction {
    id: string
    group_id: string
    transaction_type: TransactionType
    category_id: string
    payee: string
    description: string | null
    amount: number | null
    usage_count: number
    created_at: string
}

// Member Type
export interface Member {
    id: string
    group_id: string
    user_id: string | null  // Supabase Auth 사용자 ID
    name: string
    role: 'admin' | 'member'  // 관리자 또는 일반 멤버
    avatar: string
    color: string
    bg_color: string
}

// UI Component Types (프론트엔드에서 사용)
export interface TransactionUI {
    id: number | string
    category: string
    icon: string
    amount: number
    date: string
    rawDate: string // 원본 날짜 (YYYY-MM-DD)
    color: string
    payee: string
    description: string | null
    memberName: string // 지출자 이름
    transactionType: TransactionType
}

export interface CategoryDataUI {
    name: string
    value: number
    color: string
}

export interface MemberSpendingUI {
    id: string
    name: string
    avatar: string
    amount: number
    color: string
    bgColor: string
}

// 변환 함수들
export function transactionToUI(
    transaction: Transaction,
    category: Category,
    member: Member
): TransactionUI {
    return {
        id: transaction.id,
        category: category.name,
        icon: category.icon,
        amount: transaction.amount,
        date: formatDate(transaction.date),
        rawDate: transaction.date,
        color: category.color,
        payee: transaction.payee,
        description: transaction.description ?? null,
        memberName: member.name,
        transactionType: transaction.transaction_type ?? 'expense',
    }
}

export function memberToUI(member: Member, amount: number): MemberSpendingUI {
    return {
        id: member.id,
        name: member.name,
        avatar: member.avatar,
        amount,
        color: member.color,
        bgColor: member.bg_color,
    }
}

// 날짜 포맷팅 헬퍼
function formatDate(dateString: string): string {
    const date = new Date(dateString)
    const now = new Date()
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24))

    if (diffDays === 0) return '오늘'
    if (diffDays === 1) return '어제'
    if (diffDays < 7) return `${diffDays}일 전`

    return date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })
}
