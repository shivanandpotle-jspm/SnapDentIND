import { get, post, put, getBlob } from './client.js';

export const createOrder = (data) => post('/orders', data);
export const getPaymentConfig = () => get('/orders/payment-config');
export const verifyPayment = (data) => post('/orders/verify-payment', data);
export const getMyOrders = () => get('/orders/my-orders');
export const getAllOrders = (params = '') => get(`/orders${params ? '?' + params : ''}`);
export const getOrder = (id) => get(`/orders/${id}`);
export const updateOrderStatus = (id, status, note) => put(`/orders/${id}/status`, { status, note });
export const downloadInvoice = (id) => getBlob(`/orders/${id}/invoice`);
export const getInvoiceReport = (params = '') => get(`/orders/reports/invoices${params ? '?' + params : ''}`);
export const downloadInvoiceReportPDF = (params = '') => getBlob(`/orders/reports/invoices/pdf${params ? '?' + params : ''}`);
