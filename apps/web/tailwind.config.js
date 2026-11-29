/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          primary: 'var(--color-bg-primary)',
          surface: 'var(--color-bg-surface)',
          sidebar: 'var(--color-bg-sidebar)',
        },
        brand: {
          primary: 'var(--color-brand-primary)',
          'primary-hover': 'var(--color-brand-primary-hover)',
        },
        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          muted: 'var(--color-text-muted)',
        },
        border: {
          subtle: 'var(--color-border-subtle)',
          focus: 'var(--color-border-focus)',
        },
        status: {
          info: {
            bg: 'var(--color-status-info-bg)',
            text: 'var(--color-status-info-text)',
          },
          success: {
            bg: 'var(--color-status-success-bg)',
            text: 'var(--color-status-success-text)',
          },
          warning: {
            bg: 'var(--color-status-warning-bg)',
            text: 'var(--color-status-warning-text)',
          },
          danger: {
            bg: 'var(--color-status-danger-bg)',
            text: 'var(--color-status-danger-text)',
          },
          neutral: {
            bg: 'var(--color-status-neutral-bg)',
            text: 'var(--color-status-neutral-text)',
          },
        },
        sidebar: {
          bg: 'var(--sidebar-bg)',
          'bg-hover': 'var(--sidebar-bg-hover)',
          'bg-active': 'var(--sidebar-bg-active)',
          border: 'var(--sidebar-border)',
          'text-primary': 'var(--sidebar-text-primary)',
          'text-secondary': 'var(--sidebar-text-secondary)',
          'text-muted': 'var(--sidebar-text-muted)',
          'brand-primary': 'var(--sidebar-brand-primary)',
          'brand-hover': 'var(--sidebar-brand-hover)',
          accent: 'var(--sidebar-accent)',
          'accent-light': 'var(--sidebar-accent-light)',
        },
      },
      spacing: {
        '0': 'var(--space-0)',
        '1': 'var(--space-1)',
        '2': 'var(--space-2)',
        '3': 'var(--space-3)',
        '4': 'var(--space-4)',
        '5': 'var(--space-5)',
        '6': 'var(--space-6)',
        '8': 'var(--space-8)',
        '10': 'var(--space-10)',
        '12': 'var(--space-12)',
        '16': 'var(--space-16)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        full: 'var(--radius-full)',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
      },
      fontSize: {
        caption: ['0.75rem', { lineHeight: '1.125rem' }],
        overline: ['0.6875rem', { lineHeight: '1rem' }],
        xs: 'var(--text-xs)',
        sm: 'var(--text-sm)',
        base: 'var(--text-base)',
        lg: 'var(--text-lg)',
        xl: 'var(--text-xl)',
        '2xl': 'var(--text-2xl)',
        '3xl': 'var(--text-3xl)',
      },
    },
  },
  plugins: [],
}