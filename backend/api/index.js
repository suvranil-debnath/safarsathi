import vercelHandler from '../dist/src/vercel.js';

export default async function handler(req, res) {
  return vercelHandler(req, res);
}
