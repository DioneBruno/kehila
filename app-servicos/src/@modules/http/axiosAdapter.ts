import type { AxiosRequestConfig } from "axios";
import { api } from "src/boot/axios";
import type HttpClient from "./httpClient.interface";

export default class AxiosAdapter implements HttpClient {
  async get(url: string, config?: AxiosRequestConfig) {
    return (await api.get(url, config)).data;
  }
  async post(url: string, request: object, config?: AxiosRequestConfig) {
    return (await api.post(url, request, config)).data;
  }
  async put(url: string, request: object, config?: AxiosRequestConfig) {
    return (await api.put(url, request, config)).data;
  }
  async patch(url: string, request: object, config?: AxiosRequestConfig) {
    return (await api.patch(url, request, config)).data;
  }
  async delete(url: string) {
    return (await api.delete(url)).data;
  }
}
