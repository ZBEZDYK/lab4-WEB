const template = document.getElementById("card-template");

export const safeImageURL = (input) => {
  try {
    const url = new URL(input, document.baseURI);
    return /^(https?:)$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
};

export const checkCardImage = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  const finish = (message) => {
    clearTimeout(timeout);
    image.onload = null;
    image.onerror = null;
    if (message) {
      image.removeAttribute("src");
      reject(new Error(message));
      return;
    }
    resolve();
  };
  const timeout = setTimeout(() => {
    finish("Изображение загружается слишком долго. Попробуйте ещё раз или вставьте другую ссылку.");
  }, 20_000);
  image.onload = () => finish();
  image.onerror = () => {
    finish("Не удалось загрузить изображение. Вставьте прямую ссылку на картинку.");
  };
  image.src = url;
});

export const renderLikes = (cardElement, likes, userId) => {
  const button = cardElement.querySelector(".card__like-button");
  const count = cardElement.querySelector(".card__like-count");
  const isLiked = likes.some(({ _id }) => _id === userId);
  button.classList.toggle("card__like-button_is-active", isLiked);
  button.setAttribute("aria-pressed", String(isLiked));
  count.textContent = likes.length;
};

export const deleteCard = (cardElement) => cardElement.remove();

export const createCardElement = (
  card,
  userId,
  { onPreviewPicture, onLikeIcon, onDeleteCard, onInfoClick }
) => {
  const cardElement = template.content.querySelector(".card").cloneNode(true);
  const image = cardElement.querySelector(".card__image");
  const likeButton = cardElement.querySelector(".card__like-button");
  const deleteButton = cardElement.querySelector(".card__control-button_type_delete");
  const infoButton = cardElement.querySelector(".card__control-button_type_info");
  const imageURL = safeImageURL(card.link);

  if (imageURL) image.src = imageURL;
  image.alt = card.name;
  cardElement.querySelector(".card__title").textContent = card.name;

  renderLikes(cardElement, card.likes, userId);
  likeButton.addEventListener("click", () => {
    onLikeIcon(card._id, likeButton.getAttribute("aria-pressed") === "true", cardElement, likeButton);
  });
  if (card.owner._id === userId) {
    deleteButton.addEventListener("click", () => onDeleteCard(card._id, cardElement));
  } else {
    deleteButton.remove();
  }
  infoButton.addEventListener("click", () => onInfoClick(card._id, infoButton));
  if (imageURL) image.addEventListener("click", () => onPreviewPicture({ name: card.name, link: imageURL }));

  return cardElement;
};
