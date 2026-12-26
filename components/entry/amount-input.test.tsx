import { fireEvent, render, screen } from '@testing-library/react'
import { AmountInput } from './amount-input'

it('취소 내역은 마이너스로 보이고, 고쳐도 숫자만 전달한다', () => {
    const onAmountChange = jest.fn()
    render(<AmountInput amount="26720" negative onAmountChange={onAmountChange} keypadVisible={false} onToggleKeypad={jest.fn()} />)
    const input = screen.getByLabelText('금액') as HTMLInputElement
    expect(input.value).toBe('-26,720')
    fireEvent.change(input, { target: { value: '-26,72' } })
    expect(onAmountChange).toHaveBeenCalledWith('2672')
})
