import { apiRequest } from '@/shared/api/http';
import type {
    School,
    Teacher,
    TeacherFilters,
    TeacherProfile,
    TeacherRequest,
} from './types';

export const teachersApi = {
    list: (filters: TeacherFilters = {}, signal?: AbortSignal) =>
        apiRequest<Teacher[]>('/teachers', { query: filters, signal }),
    detail: (id: number, signal?: AbortSignal) =>
        apiRequest<Teacher>(`/teachers/${id}`, { signal }),
    profile: (id: number, semesterId: number, signal?: AbortSignal) =>
        apiRequest<TeacherProfile>(`/teachers/${id}/profile`, {
            query: { semester_id: semesterId },
            signal,
        }),
    create: (json: TeacherRequest) =>
        apiRequest<Teacher>('/teachers', { method: 'POST', json }),
    update: (id: number, json: TeacherRequest) =>
        apiRequest<Teacher>(`/teachers/${id}`, { method: 'PUT', json }),
    remove: (id: number) =>
        apiRequest<void>(`/teachers/${id}`, { method: 'DELETE' }),
    schools: (signal?: AbortSignal) =>
        apiRequest<School[]>('/schools', { query: { limit: 100 }, signal }),
};
