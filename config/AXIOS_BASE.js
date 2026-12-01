import axios from 'axios';
import { API_ORIGIN } from './origin';
const base = axios.create({ baseURL: API_ORIGIN + '/no-auth' });
export default function useAxiosBase() { return base; }
