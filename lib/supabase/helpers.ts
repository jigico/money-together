import { supabase } from './client'

interface CurrentMember {
    id: string
    group_id: string
}

// Promise 자체를 캐시해, 동시에 호출돼도 요청을 한 번만 보낸다
let currentMemberPromise: Promise<CurrentMember | null> | null = null

async function fetchCurrentMember(): Promise<CurrentMember | null> {
    try {
        // 기기에 저장된 세션을 읽는다. 이 ID는 조회 조건으로만 쓰고, 권한은 RLS가 확인한다
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) {
            console.error('No authenticated user found')
            return null
        }

        const { data, error } = await supabase
            .from('members')
            .select('id, group_id')
            .eq('user_id', session.user.id)
            .maybeSingle() as { data: CurrentMember | null, error: any }

        if (error || !data) {
            console.error('Error fetching current member:', error)
            return null
        }

        return data
    } catch (error) {
        console.error('Error in fetchCurrentMember:', error)
        return null
    }
}

function getCurrentMember(): Promise<CurrentMember | null> {
    if (!currentMemberPromise) {
        currentMemberPromise = fetchCurrentMember().then((member) => {
            // 실패한 결과는 캐시하지 않아 다음 호출에서 다시 시도한다
            if (!member) currentMemberPromise = null
            return member
        })
    }
    return currentMemberPromise
}

// 현재 그룹 ID 가져오기
export async function getCurrentGroupId(): Promise<string | null> {
    return (await getCurrentMember())?.group_id ?? null
}

// 현재 로그인한 사용자의 멤버 ID 가져오기
export async function getCurrentUserMemberId(): Promise<string | null> {
    return (await getCurrentMember())?.id ?? null
}

// 캐시 초기화 (로그아웃 시 등)
export function clearGroupCache() {
    currentMemberPromise = null
}
