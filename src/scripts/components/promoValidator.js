export const createPromoValidator = (input, badge) => {
  const promoPattern = new RegExp(input.pattern, "v");
  let savedCode = "";
  let storageKey;

  const applyCode = (code) => {
    savedCode = promoPattern.test(code) ? code : "";
    badge.hidden = !savedCode;
  };

  const load = (userId) => {
    storageKey = `mesto:author-promo:${userId}`;
    let code = "";
    try {
      code = localStorage.getItem(storageKey) ?? "";
    } catch {
      // The profile can still use a promo code while the page is open.
    }
    applyCode(code);
  };

  const fillInput = () => {
    input.value = savedCode;
  };

  const save = (code) => {
    applyCode(code);
    try {
      if (savedCode) {
        localStorage.setItem(storageKey, savedCode);
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch {
      // Keep the new badge state in memory if storage is unavailable.
    }
  };

  return { load, fillInput, save };
};
