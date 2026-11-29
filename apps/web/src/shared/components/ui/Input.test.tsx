import { render, screen, fireEvent } from '@testing-library/react'
import { Input } from './Input'

describe('Input', () => {
  it('renders with default props', () => {
    render(<Input placeholder="Enter text" />)
    expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument()
  })

  it('renders with value', () => {
    render(<Input value="Test value" readOnly />)
    expect(screen.getByDisplayValue('Test value')).toBeInTheDocument()
  })

  it('handles onChange', () => {
    const handleChange = vi.fn()
    render(<Input onChange={handleChange} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'new value' } })
    expect(handleChange).toHaveBeenCalled()
  })

  it('handles disabled state', () => {
    render(<Input disabled placeholder="Disabled" />)
    expect(screen.getByPlaceholderText('Disabled')).toBeDisabled()
  })

  it('renders with error state', () => {
    render(<Input error="This field is required" />)
    expect(screen.getByRole('alert')).toHaveTextContent('This field is required')
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
  })

  it('renders with label', () => {
    render(<Input label="Email" />)
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('renders with required indicator', () => {
    render(<Input label="Email" required />)
    expect(screen.getByLabelText(/Email/i)).toBeRequired()
  })

  it('handles different input types', () => {
    const { rerender, container } = render(<Input type="text" />)
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'text')

    rerender(<Input type="email" />)
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'email')

    rerender(<Input type="number" />)
    expect(screen.getByRole('spinbutton')).toHaveAttribute('type', 'number')

    rerender(<Input type="password" />)
    expect(container.querySelector('input[type="password"]')).toBeInTheDocument()
  })

  it('applies min and max for number type', () => {
    render(<Input type="number" min={0} max={100} />)
    const input = screen.getByRole('spinbutton')
    expect(input).toHaveAttribute('min', '0')
    expect(input).toHaveAttribute('max', '100')
  })

  it('applies step for number type', () => {
    render(<Input type="number" step={0.01} />)
    expect(screen.getByRole('spinbutton')).toHaveAttribute('step', '0.01')
  })
})