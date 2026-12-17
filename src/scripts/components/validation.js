const findInputError = (formElement, inputElement) => {
  const error = inputElement.ownerDocument.getElementById(`${inputElement.id}-error`);
  return error && formElement.contains(error) ? error : null;
};

const showInputError = (formElement, inputElement, message, settings) => {
  const error = findInputError(formElement, inputElement);
  inputElement.classList.add(settings.inputErrorClass);
  inputElement.setAttribute('aria-invalid', 'true');
  if (error) {
    error.textContent = message;
    error.classList.add(settings.errorClass);
  }
};

const hideInputError = (formElement, inputElement, settings) => {
  const error = findInputError(formElement, inputElement);
  inputElement.classList.remove(settings.inputErrorClass);
  inputElement.removeAttribute('aria-invalid');
  if (error) {
    error.textContent = '';
    error.classList.remove(settings.errorClass);
  }
};

const getCustomMessage = (input) => {
  if (input.validity.patternMismatch) return input.dataset.errorMessage || '';
  if (input.type !== 'url' || !input.value || input.validity.typeMismatch) return '';
  try {
    const url = new URL(input.value);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return '';
  } catch {
    // Let the same message describe an invalid URL.
  }
  return 'Введите ссылку HTTP или HTTPS без логина и пароля.';
};

const pendingForms = new WeakSet();

const checkInputValidity = (formElement, inputElement, settings) => {
  inputElement.setCustomValidity(getCustomMessage(inputElement));
  if (inputElement.validity.valid) {
    hideInputError(formElement, inputElement, settings);
  } else {
    showInputError(formElement, inputElement, inputElement.validationMessage, settings);
  }
};

const hasInvalidInput = (inputList) => inputList.some(input => !input.validity.valid);
const getInputs = (form, settings) => [...form.querySelectorAll(settings.inputSelector)];

const disableSubmitButton = (button, settings) => {
  button.disabled = true;
  button.classList.add(settings.inactiveButtonClass);
};

const enableSubmitButton = (button, settings) => {
  button.disabled = false;
  button.classList.remove(settings.inactiveButtonClass);
};

const toggleButtonState = (inputList, button, settings) => {
  if (hasInvalidInput(inputList)) {
    disableSubmitButton(button, settings);
  } else {
    enableSubmitButton(button, settings);
  }
};

const setEventListeners = (formElement, settings) => {
  const inputList = Array.from(formElement.querySelectorAll(settings.inputSelector));
  const button = formElement.querySelector(settings.submitButtonSelector);
  if (!button) return;
  toggleButtonState(inputList, button, settings);
  inputList.forEach(input => {
    input.addEventListener('input', () => {
      checkInputValidity(formElement, input, settings);
      toggleButtonState(inputList, button, settings);
    });
  });
};

export const clearValidation = (formElement, settings) => {
  formElement.querySelectorAll(settings.inputSelector).forEach(input => {
    input.setCustomValidity('');
    hideInputError(formElement, input, settings);
  });
  const button = formElement.querySelector(settings.submitButtonSelector);
  if (button) toggleButtonState(getInputs(formElement, settings), button, settings);
};

export const enableValidation = (settings) => {
  document.querySelectorAll(settings.formSelector).forEach(form => setEventListeners(form, settings));
};

export const onValidSubmit = (form, settings, onSubmit) => {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (pendingForms.has(form)) return;
    const inputs = getInputs(form, settings);
    const button = form.querySelector(settings.submitButtonSelector);
    inputs.forEach(input => checkInputValidity(form, input, settings));
    toggleButtonState(inputs, button, settings);
    if (!hasInvalidInput(inputs)) onSubmit();
  });
};

export const setFormPending = (form, settings, pending) => {
  const button = form.querySelector('button[type="submit"]');
  const inputs = getInputs(form, settings);
  if (pending) {
    pendingForms.add(form);
    inputs.forEach(input => { input.disabled = true; });
    button.disabled = true;
  } else {
    pendingForms.delete(form);
    inputs.forEach(input => { input.disabled = false; });
    toggleButtonState(inputs, button, settings);
  }
};
