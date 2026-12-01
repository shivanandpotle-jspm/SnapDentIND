import { get, post, put, del } from './client.js';

export const getTestimonials = (params = '') => get(`/testimonials${params ? '?' + params : ''}`);
export const createTestimonial = (data) => post('/testimonials', data);
export const updateTestimonial = (id, data) => put(`/testimonials/${id}`, data);
export const deleteTestimonial = (id) => del(`/testimonials/${id}`);
