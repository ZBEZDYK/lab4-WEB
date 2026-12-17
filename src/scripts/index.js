import * as api from "./components/api.js";
import { clearValidation, enableValidation, onValidSubmit, setFormPending } from "./components/validation.js";
import { checkCardImage, createCardElement, deleteCard, renderLikes, safeImageURL } from "./components/card.js";
import { openModalWindow, closeModalWindow, setCloseModalWindowEventListeners } from "./components/modal.js";
import { createPromoValidator } from "./components/promoValidator.js";

const validationSettings = {
  formSelector: ".popup__form",
  inputSelector: ".popup__input",
  submitButtonSelector: ".popup__button",
  inactiveButtonClass: "popup__button_disabled",
  inputErrorClass: "popup__input_type_error",
  errorClass: "popup__error_visible",
};

// DOM узлы
const placesWrap = document.querySelector(".places__list");
const profileFormModalWindow = document.querySelector(".popup_type_edit");
const profileForm = profileFormModalWindow.querySelector(".popup__form");
const profileTitleInput = profileForm.querySelector(".popup__input_type_name");
const profileDescriptionInput = profileForm.querySelector(".popup__input_type_description");
const profilePromoInput = profileForm.elements.namedItem("author-promo");

const cardFormModalWindow = document.querySelector(".popup_type_new-card");
const cardForm = cardFormModalWindow.querySelector(".popup__form");
const cardNameInput = cardForm.querySelector(".popup__input_type_card-name");
const cardLinkInput = cardForm.querySelector(".popup__input_type_url");

const imageModalWindow = document.querySelector(".popup_type_image");
const imageElement = imageModalWindow.querySelector(".popup__image");
const imageCaption = imageModalWindow.querySelector(".popup__caption");

const openProfileFormButton = document.querySelector(".profile__edit-button");
const openCardFormButton = document.querySelector(".profile__add-button");

const profileTitle = document.querySelector(".profile__title");
const profileDescription = document.querySelector(".profile__description");
const profileAvatar = document.querySelector(".profile__image");
const promoValidator = createPromoValidator(profilePromoInput, document.querySelector(".profile__promo-badge"));

const avatarFormModalWindow = document.querySelector(".popup_type_edit-avatar");
const avatarForm = avatarFormModalWindow.querySelector(".popup__form");
const avatarInput = avatarForm.querySelector(".popup__input");

const statusLabel = document.querySelector(".app-status");
const infoPopup = document.querySelector(".popup_type_info");
const infoTitle = infoPopup.querySelector(".popup__title");
const infoList = infoPopup.querySelector(".popup__info");
const likesTitle = infoPopup.querySelector(".popup__text");
const likedByList = infoPopup.querySelector(".popup__list");
const definitionTemplate = document.querySelector("#popup-info-definition-template");
const badgeTemplate = document.querySelector("#popup-info-user-preview-template");
const removePopup = document.querySelector(".popup_type_remove-card");
const removeForm = removePopup.querySelector(".remove-form");
const removeStatus = removeForm.querySelector(".remove-form__status");
const formSubmitButtons = new Map(
  [profileForm, avatarForm, cardForm, removeForm].map((form) => [
    form, form.querySelector('button[type="submit"]'),
  ])
);
const formRequests = new WeakSet();
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", year: "numeric",
});

let userId;
let removal;

const showError = (error, target = statusLabel) => {
  target.textContent = error instanceof Error ? error.message : "Не удалось выполнить запрос.";
};

const setProfile = ({ name, about, avatar }) => {
  profileTitle.textContent = name;
  profileDescription.textContent = about;
  const imageURL = safeImageURL(avatar);
  profileAvatar.style.backgroundImage = imageURL ? `url(${JSON.stringify(imageURL)})` : "";
};

const handlePreviewPicture = ({ name, link }) => {
  imageElement.src = link;
  imageElement.alt = name;
  imageCaption.textContent = name;
  openModalWindow(imageModalWindow);
};

const handleLike = async (cardId, isLiked, element, button) => {
  button.disabled = true;
  statusLabel.textContent = "";
  try {
    const { likes } = await api.changeLikeCardStatus(cardId, isLiked);
    renderLikes(element, likes, userId);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
};

const handleRemoveRequest = (cardId, element) => {
  if (formRequests.has(removeForm)) return;
  removal = { cardId, element };
  removeStatus.textContent = "";
  openModalWindow(removePopup);
};

const makeDefinition = (term, description) => {
  const item = definitionTemplate.content.cloneNode(true);
  item.querySelector(".popup__info-term").textContent = term;
  item.querySelector(".popup__info-description").textContent = description;
  return item;
};

const handleInfo = async (cardId, button) => {
  button.disabled = true;
  statusLabel.textContent = "";
  try {
    const cards = await api.getCardList();
    const card = cards.find(({ _id }) => _id === cardId);
    if (!card) throw new Error("Карточка больше недоступна.");
    if (!button.isConnected || document.querySelector(".popup_is-opened")) return;
    const date = new Date(card.createdAt);
    infoTitle.textContent = card.name;
    infoList.replaceChildren(
      makeDefinition("Автор:", card.owner.name),
      makeDefinition("Дата создания:", Number.isNaN(date.getTime()) ? "Не указана" : dateFormat.format(date)),
      makeDefinition("Лайки:", card.likes.length)
    );
    likesTitle.textContent = card.likes.length ? "Понравилось пользователям:" : "Пока нет лайков";
    likedByList.replaceChildren(...card.likes.map(({ name }) => {
      const badge = badgeTemplate.content.cloneNode(true);
      badge.querySelector(".popup__list-item").textContent = name;
      return badge;
    }));
    openModalWindow(infoPopup);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
};

const makeCard = (card) => createCardElement(card, userId, {
  onPreviewPicture: handlePreviewPicture,
  onLikeIcon: handleLike,
  onDeleteCard: handleRemoveRequest,
  onInfoClick: handleInfo,
});

const loadWorkspace = async () => {
  const [cards, profile] = await Promise.all([api.getCardList(), api.getUserInfo()]);
  userId = profile._id;
  setProfile(profile);
  promoValidator.load(userId);
  placesWrap.replaceChildren(...cards.map(makeCard));
};

const withSubmit = async (form, pendingText, operation, errorTarget) => {
  if (formRequests.has(form)) return;
  formRequests.add(form);
  const button = formSubmitButtons.get(form);
  const label = button.textContent;
  errorTarget.textContent = "";
  button.textContent = pendingText;
  setFormPending(form, validationSettings, true);
  try {
    await operation();
  } catch (error) {
    showError(error, errorTarget);
  } finally {
    formRequests.delete(form);
    button.textContent = label;
    setFormPending(form, validationSettings, false);
  }
};

const getFormStatus = (form) => {
  const status = document.createElement("p");
  status.className = "form-status";
  status.setAttribute("role", "status");
  formSubmitButtons.get(form).before(status);
  return status;
};

const profileStatus = getFormStatus(profileForm);
const avatarStatus = getFormStatus(avatarForm);
const cardStatus = getFormStatus(cardForm);

const submitValidated = (form, status, pending, action, popup, reset) => {
  onValidSubmit(form, validationSettings, () => {
    if (!userId) return;
    withSubmit(form, pending, async () => {
      await action();
      if (reset) form.reset();
      clearValidation(form, validationSettings);
      if (popup.classList.contains("popup_is-opened")) closeModalWindow(popup);
    }, status);
  });
};

submitValidated(profileForm, profileStatus, "Сохранение…", async () => {
  const promoCode = profilePromoInput.value;
  const profile = await api.setUserInfo({
    name: profileTitleInput.value,
    about: profileDescriptionInput.value,
  });
  setProfile(profile);
  promoValidator.save(promoCode);
}, profileFormModalWindow, false);

submitValidated(avatarForm, avatarStatus, "Сохранение…", async () => {
  setProfile(await api.setAvatar(new URL(avatarInput.value).href));
}, avatarFormModalWindow, true);

submitValidated(cardForm, cardStatus, "Загрузка…", async () => {
  const name = cardNameInput.value;
  const link = new URL(cardLinkInput.value).href;
  await checkCardImage(link);
  const card = await api.addCard({ name, link });
  placesWrap.prepend(makeCard(card));
}, cardFormModalWindow, true);

removeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!removal) return;
  const { cardId, element } = removal;
  withSubmit(removeForm, "Удаление…", async () => {
    await api.deleteCard(cardId);
    deleteCard(element);
    removal = undefined;
    closeModalWindow(removePopup);
  }, removeStatus);
});

const setUpFormOpen = (button, form, popup, status, prepare) => {
  button.addEventListener("click", () => {
    if (!userId || formRequests.has(form)) return;
    status.textContent = "";
    prepare();
    clearValidation(form, validationSettings);
    openModalWindow(popup);
  });
};

setUpFormOpen(openProfileFormButton, profileForm, profileFormModalWindow, profileStatus, () => {
  profileTitleInput.value = profileTitle.textContent;
  profileDescriptionInput.value = profileDescription.textContent;
  promoValidator.fillInput();
});
setUpFormOpen(profileAvatar, avatarForm, avatarFormModalWindow, avatarStatus, () => avatarForm.reset());
setUpFormOpen(openCardFormButton, cardForm, cardFormModalWindow, cardStatus, () => cardForm.reset());

document.querySelectorAll(".popup").forEach(setCloseModalWindowEventListeners);
enableValidation(validationSettings);
loadWorkspace().catch(showError);
