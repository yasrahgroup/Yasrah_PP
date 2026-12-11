import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'

import { Button } from '@/shared/components/ui/Button'
import { Input } from '@/shared/components/ui/Input'
import { Select } from '@/shared/components/ui/Select'
import { Badge } from '@/shared/components/ui/Badge'
import { Card } from '@/shared/components/ui/Card'
import { Modal } from '@/shared/components/ui/Modal'
import { Pagination } from '@/shared/components/ui/Pagination'
import { Stepper } from '@/shared/components/ui/Stepper'
import { ToastManager } from '@/shared/components/ui/Toast'
import { DataTable } from '@/shared/components/DataTable'
import { CommandPalette } from '@/shared/components/ui/CommandPalette'

// Helper to check axe violations
async function expectNoAxeViolations(container: HTMLElement) {
  const results = await axe(container)
  if (results.violations && results.violations.length > 0) {
    const violationSummaries = results.violations.map(v => v.help).join(', ')
    throw new Error(`Axe violations found: ${violationSummaries}`)
  }
}

describe('Accessibility - WCAG 2.2 AA', () => {
  describe('Button', () => {
    it('should have no axe violations', async () => {
      const { container } = render(<Button>Test Button</Button>)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations with variants', async () => {
      const { container } = render(
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="success">Success</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="outline">Outline</Button>
        </div>
      )
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations with loading state', async () => {
      const { container } = render(<Button isLoading>Loading</Button>)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations when disabled', async () => {
      const { container } = render(<Button disabled>Disabled</Button>)
      await expectNoAxeViolations(container)
    })
  })

  describe('Input', () => {
    it('should have no axe violations', async () => {
      const { container } = render(<Input label="Test Input" />)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations with error', async () => {
      const { container } = render(<Input label="Test Input" error="This field is required" />)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations with helper text', async () => {
      const { container } = render(<Input label="Test Input" helperText="Helper text" />)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations when required', async () => {
      const { container } = render(<Input label="Test Input" required />)
      await expectNoAxeViolations(container)
    })
  })

  describe('Select', () => {
    it('should have no axe violations', async () => {
      const { container } = render(
        <Select
          label="Test Select"
          options={[
            { value: '1', label: 'Option 1' },
            { value: '2', label: 'Option 2' },
          ]}
        />
      )
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations with error', async () => {
      const { container } = render(
        <Select
          label="Test Select"
          options={[{ value: '1', label: 'Option 1' }]}
          error="Please select an option"
        />
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('Badge', () => {
    it('should have no axe violations', async () => {
      const { container } = render(<Badge label="Test Badge" />)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations when interactive', async () => {
      const { container } = render(<Badge label="Test Badge" onClick={() => {}} />)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations when removable', async () => {
      const { container } = render(<Badge label="Test Badge" removable onRemove={() => {}} />)
      await expectNoAxeViolations(container)
    })
  })

  describe('Card', () => {
    it('should have no axe violations', async () => {
      const { container } = render(<Card>Card content</Card>)
      await expectNoAxeViolations(container)
    })

    it('should have no axe violations when clickable', async () => {
      const { container } = render(<Card onClick={() => {}}>Clickable card</Card>)
      await expectNoAxeViolations(container)
    })
  })

  describe('Modal', () => {
    it('should have no axe violations when open', async () => {
      const { container } = render(
        <Modal isOpen={true} onClose={() => {}} title="Test Modal">
          Modal content
        </Modal>
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('Pagination', () => {
    it('should have no axe violations', async () => {
      const { container } = render(
        <Pagination
          currentPage={1}
          totalPages={5}
          totalItems={50}
          onPageChange={() => {}}
        />
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('Stepper', () => {
    it('should have no axe violations', async () => {
      const { container } = render(
        <Stepper
          steps={[
            { id: '1', label: 'Step 1' },
            { id: '2', label: 'Step 2' },
            { id: '3', label: 'Step 3' },
          ]}
          currentStep="2"
          completedSteps={['1']}
        />
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('Toast', () => {
    it('should have no axe violations', async () => {
      const { container } = render(
        <ToastManager
          toasts={[
            { id: '1', type: 'success', title: 'Success', message: 'Operation completed' },
            { id: '2', type: 'error', title: 'Error', message: 'Operation failed' },
          ]}
          onClose={() => {}}
        />
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('DataTable', () => {
    it('should have no axe violations', async () => {
      const { container } = render(
        <DataTable
          columns={[
            { key: 'name', header: 'Name' },
            { key: 'email', header: 'Email' },
          ]}
          data={[
            { name: 'John', email: 'john@example.com' },
            { name: 'Jane', email: 'jane@example.com' },
          ]}
          keyExtractor={(row) => row.name}
        />
      )
      await expectNoAxeViolations(container)
    })
  })

  describe('CommandPalette', () => {
    it('should have no axe violations when open', async () => {
      const { container } = render(
        <CommandPalette
          isOpen={true}
          onClose={() => {}}
          items={[
            { id: '1', label: 'Test Command', action: () => {} },
          ]}
        />
      )
      await expectNoAxeViolations(container)
    })
  })
})