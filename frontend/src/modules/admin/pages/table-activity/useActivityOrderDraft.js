import { useCallback, useMemo, useState } from 'react';
import { getProductSizes } from './adminActivityUtils';

export const mapCartItemToPayload = (c) => ({
    productId: c.isCombo ? null : c.id,
    comboId: c.isCombo ? c.id : null,
    isCombo: Boolean(c.isCombo),
    sizeName: c.isCombo ? 'Combo' : c.sizeName || 'Tiêu chuẩn',
    quantity: c.quantity,
    note: c.note || null,
    toppings: c.isCombo
      ? []
      : (c.toppings || []).map((t) => ({
          toppingId: t.toppingId ?? t.id,
          quantity: t.quantity || 1,
        })),
  });

export function useActivityOrderDraft(products) {
  const [submittingTableOrder, setSubmittingTableOrder] = useState(false);
  const [tableOrderCart, setTableOrderCart] = useState([]);
  const [tableOrderMeta, setTableOrderMeta] = useState({ voucherCode: '' });
  const [menuSearchTerm, setMenuSearchTerm] = useState('');

  const [configProduct, setConfigProduct] = useState(null);
  const [configSizeObj, setConfigSizeObj] = useState(null);
  const [configToppings, setConfigToppings] = useState([]);
  const [configQty, setConfigQty] = useState(1);
  const [configNote, setConfigNote] = useState('');


  const isComboSelectable = useCallback(
    (combo) => {
      if (combo.isAvailable === false || combo.isVisible === false || combo.effectiveAvailable === false) {
        return false;
      }
      if (Array.isArray(combo.comboItems) && combo.comboItems.length > 0 && products.length > 0) {
        return combo.comboItems.every((ci) => {
          const pId = ci.productId ?? ci.id;
          if (!pId) return true;
          const prod = products.find((p) => String(p.id) === String(pId));
          if (!prod) return true;
          if (prod.isAvailable === false) return false;
          if (ci.sizeName && Array.isArray(prod.sizes) && prod.sizes.length > 0) {
            const sz = prod.sizes.find(
              (s) => String(s.sizeName).toLowerCase() === String(ci.sizeName).toLowerCase()
            );
            if (sz && sz.isAvailable === false) return false;
          }
          return true;
        });
      }
      return true;
    },
    [products]
  );

  const openProductConfig = (product) => {
    const sizes = getProductSizes(product);
    const defaultSize = sizes.find((s) => s.isAvailable !== false) || sizes[0] || null;
    setConfigProduct(product);
    setConfigSizeObj(defaultSize);
    setConfigToppings([]);
    setConfigQty(1);
    setConfigNote('');
  };

  const addProductToCart = (
    product,
    sizeObj = null,
    chosenToppings = [],
    qty = 1,
    note = ''
  ) => {
    const sizeName = sizeObj ? sizeObj.sizeName || sizeObj.name : 'Tiêu chuẩn';
    const basePrice = Number(sizeObj ? sizeObj.price : product.price || 0);
    const toppingPrice = chosenToppings.reduce((s, t) => s + Number(t.price || 0), 0);
    const unitPrice = basePrice + toppingPrice;
    const toppingKey = chosenToppings
      .map((t) => t.toppingId ?? t.id)
      .sort()
      .join(',');

    const updater = (prev) => {
      const idx = prev.findIndex(
        (i) =>
          !i.isCombo &&
          i.id === product.id &&
          i.sizeName === sizeName &&
          (i.toppingKey || '') === toppingKey &&
          (i.note || '') === (note || '')
      );
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [
        ...prev,
        {
          isCombo: false,
          id: product.id,
          name: product.name,
          sizeName,
          unitPrice,
          toppings: chosenToppings,
          toppingKey,
          quantity: qty,
          note,
        },
      ];
    };

    setTableOrderCart(updater);
    setConfigProduct(null);
    setConfigToppings([]);
  };

  const addComboToCart = (combo, qty = 1) => {
    const comboId = combo.comboId ?? combo.id;
    const unitPrice = Number(combo.price ?? combo.comboPrice ?? 0);
    const updater = (prev) => {
      const idx = prev.findIndex((i) => i.isCombo && i.id === comboId);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [
        ...prev,
        {
          isCombo: true,
          id: comboId,
          name: combo.name,
          sizeName: 'Combo',
          unitPrice,
          toppings: [],
          toppingKey: '',
          quantity: qty,
          note: '',
        },
      ];
    };

    setTableOrderCart(updater);
  };

  const tableOrderTotal = useMemo(
    () => tableOrderCart.reduce((sum, item) => sum + Number(item.unitPrice || 0) * item.quantity, 0),
    [tableOrderCart]
  );


  const resetDraft = useCallback(() => {
    setTableOrderCart([]);
    setTableOrderMeta({ voucherCode: '' });
    setConfigProduct(null);
  }, []);

  return {
    submittingTableOrder, setSubmittingTableOrder, tableOrderCart, setTableOrderCart,
    tableOrderMeta, setTableOrderMeta, menuSearchTerm, setMenuSearchTerm,
    configProduct, setConfigProduct, configSizeObj, setConfigSizeObj, configToppings, setConfigToppings,
    configQty, setConfigQty, configNote, setConfigNote, tableOrderTotal,
    isComboSelectable, openProductConfig, addProductToCart, addComboToCart, resetDraft,
  };
}
