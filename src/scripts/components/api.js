const API_ORIGIN = "https://mesto.nomoreparties.co";

const getResponseData = (response) => {
  if (!response.ok) throw new Error(`Сервер вернул ошибку ${response.status}.`);
  return response.status === 204 ? null : response.json();
};

const request = async (path, method, data) => {
  const cohort = import.meta.env.VITE_MESTO_COHORT?.trim();
  const token = import.meta.env.VITE_MESTO_TOKEN?.trim();
  if (!cohort || !/^[\w-]+$/.test(cohort) || !token) {
    throw new Error("Учебный API недоступен: для этого экземпляра не заданы выданные Практикумом данные.");
  }
  const response = await fetch(`${API_ORIGIN}/v1/${encodeURIComponent(cohort)}${path}`, {
    method,
    headers: { authorization: token, "Content-Type": "application/json" },
    redirect: "error",
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  return getResponseData(response);
};

export const getUserInfo = () => request("/users/me", "GET");
export const getCardList = () => request("/cards", "GET");
export const setUserInfo = ({ name, about }) => request("/users/me", "PATCH", { name, about });
export const setAvatar = (avatar) => request("/users/me/avatar", "PATCH", { avatar });
export const addCard = ({ name, link }) => request("/cards", "POST", { name, link });
export const deleteCard = (id) => request(`/cards/${encodeURIComponent(id)}`, "DELETE");
export const changeLikeCardStatus = (id, liked) =>
  request(`/cards/likes/${encodeURIComponent(id)}`, liked ? "DELETE" : "PUT");
