import { render, screen, fireEvent } from '@testing-library/react'
import { Select } from './Select'

const mockOptions = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3' },
]

describe('Select', () => {
  it('renders with options', () => {
    render(<Select options={mockOptions} placeholder="Select..." />)
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    expect(screen.getByText('Select...')).toBeInTheDocument()
  })

  it('shows options when clicked', () => {
    render(<Select options={mockOptions} placeholder="Select..." />)
    expect(screen.getByText('Option 1')).toBeInTheDocument()
    expect(screen.getByText('Option 2')).toBeInTheDocument()
    expect(screen.getByText('Option 3')).toBeInTheDocument()
  })

  it('selects an option', () => {
    const handleChange = vi.fn()
    render(<Select options={mockOptions} onChange={handleChange} placeholder="Select..." />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'option2' } })
    expect(handleChange).toHaveBeenCalled()
  })

  it('shows selected value', () => {
    render(<Select options={mockOptions} value="option2" onChange={() => {}} placeholder="Select..." />)
    expect(screen.getByDisplayValue('Option 2')).toBeInTheDocument()
  })

  it('handles disabled state', () => {
    render(<Select options={mockOptions} disabled placeholder="Select..." />)
    expect(screen.getByRole('combobox')).toBeDisabled()
  })

  it('renders with label', () => {
    render(<Select options={mockOptions} label="Choose" placeholder="Select..." />)
    expect(screen.getByLabelText('Choose')).toBeInTheDocument()
  })

  it('renders with error state', () => {
    render(<Select options={mockOptions} error="Required" placeholder="Select..." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Required')
  })
})