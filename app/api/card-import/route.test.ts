/** @jest-environment node */
import { POST } from './route'

const rpc = jest.fn()
jest.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: (...args: unknown[]) => rpc(...args) }) }))

const token = 'mt_' + 'a'.repeat(64)
const text = '신한카드(1234)승인 홍*동\n12,300원 일시불\n12/26 14:30 가상카페'
const send = (body: unknown) =>
    POST(new Request('http://localhost/api/card-import', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }))

describe('POST /api/card-import', () => {
    beforeEach(() => rpc.mockReset())

    it.each([
        ['JSON 아님', 'x', 400],
        ['null', 'null', 400],
        ['text 항목 없음', { token }, 400],
        ['글자가 아닌 내용', { token, text: 1 }, 400],
        ['너무 긴 내용', { token, text: '가'.repeat(1001) }, 400],
        ['너무 큰 본문', 'x'.repeat(8001), 400],
        ['토큰 형식 오류', { token: 'abc', text }, 401],
    ])('%s 은 DB를 호출하지 않고 거부한다', async (_, body, status) => {
        expect((await send(body)).status).toBe(status)
        expect(rpc).not.toHaveBeenCalled()
    })

    it('text 항목이 없으면 무엇이 빠졌는지 알려준다', async () => {
        expect(await (await send({ token })).json()).toMatchObject({ result: 'missing_text' })
    })

    it('결제가 아닌 내용은 DB에 보내지 않는다', async () => {
        const response = await send({ token, text: '인증번호 123456' })
        expect(await response.json()).toMatchObject({ result: 'ignored' })
        expect(rpc).not.toHaveBeenCalled()
    })

    it.each([{ token, text: '' }, { token, text: ' \n' }])('내용이 비어 있으면 연결 확인으로 처리한다: %j', async (body) => {
        rpc.mockResolvedValue({ data: 'connected', error: null })
        expect(await (await send(body)).json()).toMatchObject({ result: 'connected' })
        expect(rpc).toHaveBeenCalledWith('import_card_message', expect.objectContaining({ p_kind: 'ping' }))
    })

    it.each([
        ['본문만으로 충분하면 제목을 빼고 읽는다', 'KB Pay', text, 'approve', '가상카페', text],
        ['제목에 금액이 있으면 합쳐 읽는다', '12,300원 승인', 'KB국민카드 1234\n가상카페', 'approve', '가상카페', '12,300원 승인\nKB국민카드 1234\n가상카페'],
        ['제목이 사용처이면 합쳐 읽는다', '가상카페', '신한카드 12,300원 승인', 'approve', '가상카페', '가상카페\n신한카드 12,300원 승인'],
    ])('알림 제목: %s', async (_, title, body, kind, payee, stored) => {
        rpc.mockResolvedValue({ data: 'registered', error: null })
        await send({ token, source: 'KB Pay', title, text: body })
        expect(rpc).toHaveBeenCalledWith('import_card_message', expect.objectContaining({
            p_kind: kind, p_amount: 12300, p_payee: payee, p_text: stored,
        }))
    })

    it('해석한 결제를 전달하고 결과를 돌려준다', async () => {
        rpc.mockResolvedValue({ data: 'registered', error: null })
        const response = await send({ token, source: '문자', text })
        expect(response.status).toBe(200)
        expect(rpc).toHaveBeenCalledWith('import_card_message', expect.objectContaining({
            p_token: token, p_kind: 'approve', p_source: '문자', p_amount: 12300, p_payee: '가상카페',
        }))
    })

    it.each([['invalid_token', 401], ['rate_limited', 429]])('%s 는 %d 로 알린다', async (data, status) => {
        rpc.mockResolvedValue({ data, error: null })
        expect((await send({ token, text })).status).toBe(status)
    })

    it('DB 오류는 500이고 로그에 토큰과 원문을 남기지 않는다', async () => {
        const log = jest.spyOn(console, 'error').mockImplementation(() => {})
        rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: text } })
        expect((await send({ token, text })).status).toBe(500)
        expect(JSON.stringify(log.mock.calls)).not.toMatch(/가상카페|mt_/)
        log.mockRestore()
    })
})
