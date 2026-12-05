import { httpClient } from '@/lib/common/httpClient';

export const authApiAdapter = {
  enterLoginQueue: async (ticketId = '') => {
    const res = await httpClient.post('/auth/queue/enter', { ticket_id: ticketId }, { timeout: 10000 });
    return res.data;
  },

  checkLoginQueue: async (ticketId) => {
    const res = await httpClient.get(`/auth/queue/status?ticket=${encodeURIComponent(ticketId)}`, { timeout: 10000 });
    return res.data;
  },

  login: async (username, password, queueTicket = '') => {
    const res = await httpClient.post(
      '/auth/login',
      { username, password },
      {
        timeout: 60000,
        headers: queueTicket ? { 'X-Queue-Ticket': queueTicket } : {},
      }
    );
    return res.data;
  },

  getAccounts: async (roleName = '') => {
    const query = roleName ? `?role=${roleName}` : '';
    const res = await httpClient.get(`/accounts${query}`);
    return res.data;
  },

  createAccount: async (accountData) => {
    const res = await httpClient.post('/accounts', accountData);
    return res.data;
  },

  getRoles: async () => {
    const res = await httpClient.get('/roles');
    return res.data;
  },
};
