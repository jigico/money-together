import { supabase } from './client'
import { getCurrentGroupId } from './helpers'

// 현재 그룹 정보 가져오기 (초대 코드 포함)
export async function getCurrentGroupInfo() {
    const groupId = await getCurrentGroupId()
    if (!groupId) {
        return null
    }

    const { data, error } = await supabase
        .from('groups')
        .select('id, name, invite_code, created_at')
        .eq('id', groupId)
        .single()

    if (error) {
        console.error('Error fetching group info:', error)
        return null
    }

    return data as { id: string; name: string; invite_code: string | null; created_at: string } | null
}

// 초대 코드 재발급. 이전 코드는 즉시 무효가 된다. 실패하면 null
export async function regenerateInviteCode(): Promise<string | null> {
    const { data, error } = await (supabase as any).rpc('regenerate_invite_code')

    if (error) {
        console.error('Error regenerating invite code:', error)
        return null
    }

    return data
}
