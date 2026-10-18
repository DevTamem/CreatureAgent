const dirtyState = new WeakMap<
  HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  { hasInteracted: boolean; hasBlurred: boolean }
>();

export function syncAriaInvalid(
  control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
): void {
  if (typeof control.checkValidity !== 'function') return;
  const isValid = control.checkValidity();

  const supportsUserInvalid =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('selector(:user-invalid)');

  if (!supportsUserInvalid) {
    control.classList.toggle('user-invalid-fallback', !isValid);
    control.classList.toggle('user-valid-fallback', isValid);
  }

  if (!isValid) {
    control.setAttribute('aria-invalid', 'true');
  } else {
    control.removeAttribute('aria-invalid');
  }
}

export function handleFormBlurCapture(event: React.FocusEvent<HTMLFormElement>): void {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement) &&
    target.required
  ) {
    const state = dirtyState.get(target) ?? { hasInteracted: false, hasBlurred: false };
    state.hasBlurred = true;
    state.hasInteracted = true;
    dirtyState.set(target, state);
    syncAriaInvalid(target);
  }
}

export function handleFormInput(event: React.FormEvent<HTMLFormElement>): void {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement) &&
    target.required
  ) {
    const state = dirtyState.get(target) ?? { hasInteracted: false, hasBlurred: false };
    state.hasInteracted = true;
    dirtyState.set(target, state);
    if (target.checkValidity()) {
      target.removeAttribute('aria-invalid');
      target.classList.remove('user-invalid-fallback');
    } else if (state.hasBlurred) {
      syncAriaInvalid(target);
    }
  }
}

export function syncFormRequiredFieldsOnSubmit(form: HTMLFormElement): boolean {
  const requiredControls = form.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input[required], textarea[required], select[required]');
  let allValid = true;
  requiredControls.forEach((control) => {
    dirtyState.set(control, { hasInteracted: true, hasBlurred: true });
    syncAriaInvalid(control);
    if (!control.checkValidity()) {
      allValid = false;
    }
  });
  return allValid;
}

