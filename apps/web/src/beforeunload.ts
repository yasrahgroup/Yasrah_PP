// Stores the form state for comparison on beforeunload
const formStateMap = new Map<string, string>();

// Convert form to plain object for comparison
function formStateToObject(form: HTMLFormElement) {
  const state: Record<string, string> = {};
  const inputs = form.elements as HTMLFormControlsCollection;
  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i] as HTMLInputElement;
    if (input.name && input.type !== 'file' && input.type !== 'submit' && input.type !== 'button') {
      state[input.name] = input.value;
    }
  }
  return state;
}

// Track form state changes
export function trackFormState(form: HTMLFormElement, formKey: string) {
  formStateMap.set(formKey, JSON.stringify(formStateToObject(form)));
}

// Check if form has unsaved changes compared to stored state
export function hasUnsavedChanges(form: HTMLFormElement, formKey: string): boolean {
  const currentState = formStateToObject(form);
  const storedStateStr = formStateMap.get(formKey);
  if (!storedStateStr) return false;
  const storedState: Record<string, string> = JSON.parse(storedStateStr);

  const currentKeys = Object.keys(currentState).sort();
  const storedKeys = Object.keys(storedState).sort();

  if (currentKeys.length !== storedKeys.length) return true;

  for (let i = 0; i < currentKeys.length; i++) {
    const key = currentKeys[i];
    if (key !== storedKeys[i] || currentState[key] !== storedState[key]) {
      return true;
    }
  }
  return false;
}

// Show beforeunload confirmation
export function showUnsavedChangesWarning() {
  const event = new Event('beforeunload', { cancelable: true });
  event.preventDefault();
  return event;
}

// Clear tracked state on successful submission
export function clearFormState(formKey: string) {
  formStateMap.delete(formKey);
}
