import { useEffect, useState } from 'react';
import publicOrderApi from '../../../../../api/public/publicOrderApi';
import { extractValidToppingsFromProduct, unwrapApiData } from './orderUtils';

export function useProductToppings(product) {
  const productId = product?.id;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const ready = result?.productId === productId && result?.attempt === attempt;

  useEffect(() => {
    if (!productId) return;
    let active = true;
    publicOrderApi.getAvailableToppingsByProduct(productId).then((response) => {
      if (!active) return;
      const toppings = unwrapApiData(response);
      if (!Array.isArray(toppings)) throw new Error('Danh sách topping không hợp lệ.');
      setResult({ productId, attempt, toppings: extractValidToppingsFromProduct({ toppings }) });
    }).catch(() => {
      if (active) setResult({ productId, attempt, failed: true });
    });
    return () => { active = false; };
  }, [productId, attempt]);

  return {
    options: ready && !result.failed ? result.toppings : extractValidToppingsFromProduct(product),
    loading: Boolean(productId) && !ready,
    failed: Boolean(ready && result.failed),
    retry: () => setAttempt((value) => value + 1),
  };
}
