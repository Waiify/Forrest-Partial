import { apiUrl } from "./apiUrl.js";

export const authApiUrl = (endpoint) => apiUrl(`auth/${endpoint}`);
