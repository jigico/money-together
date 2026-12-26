import { supabase } from './client'
import type { CardImportReview } from '@/types/database'

// 카드 결제 자동 등록: 연결 토큰과 '확인 필요' 목록. 본인 것만 RLS로 조회된다.

// 토큰 발급. 이전 토큰은 즉시 무효가 된다. 원문은 이때만 받을 수 있다. 실패하면 null
export async function issueCardImportToken(): Promise<string | null> {
    const { data, error } = await (supabase as any).rpc('issue_card_import_token')
    if (error) {
        console.error('Error issuing card import token:', error)
        return null
    }
    return data
}

// 연결 상태. 발급한 적이 없으면 null
export async function getCardImportConnection(): Promise<{ last_used_at: string | null } | null> {
    const { data, error } = await supabase
        .from('card_import_tokens' as any)
        .select('last_used_at')
        .maybeSingle()
    if (error) console.error('Error fetching card import connection:', error)
    return data as { last_used_at: string | null } | null
}

// 카드 결제로 자동 등록된 거래인지. 표시용이라 조회에 실패하면 false
export async function isAutoImported(transactionId: string): Promise<boolean> {
    const { data, error } = await (supabase as any).rpc('is_auto_imported', { p_transaction_id: transactionId })
    if (error) console.error('Error checking auto import:', error)
    return data === true
}

// 확인 필요 목록 (최신순)
export async function getCardImportReviews(): Promise<CardImportReview[]> {
    const { data, error } = await supabase
        .from('card_imports' as any)
        .select('id, reason, source, raw_text, amount, payee, used_on, received_at')
        .eq('status', 'review')
        .order('received_at', { ascending: false })
    if (error) {
        console.error('Error fetching card import reviews:', error)
        return []
    }
    return data as unknown as CardImportReview[]
}

// 확인을 마친 건 삭제 (원문도 함께 지워진다)
export async function deleteCardImportReview(id: string): Promise<boolean> {
    const { error } = await supabase.from('card_imports' as any).delete().eq('id', id)
    if (error) console.error('Error deleting card import review:', error)
    return !error
}
