import type { LoginRequest, LoginResponse, Manager } from "@/types/api";
import { client } from "./client";


export async function login(email: string, password: string): Promise<LoginResponse> {
    const payload: LoginRequest = { email, password };
    const { data } = await client.post<LoginResponse>('/auth/login', payload);
    return data;
}


export async function getMe(): Promise<Manager> {
    const { data } = await client.get<Manager>('/auth/me');
    return data;
}
