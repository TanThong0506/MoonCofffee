import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import MediaImage from '../../../../../components/MediaImage';

export default function CartFlightLayer({ items, onComplete }) {
  if (!items.length) return null;
  return createPortal(
    <div aria-hidden="true" data-cart-flight className="pointer-events-none fixed inset-0 z-[150] overflow-hidden">
      {items.map(({ id, image, startX, startY, endX, endY }) => {
        const size = 76;
        const lift = Math.min(100, Math.max(42, Math.abs(endX - startX) * .24));
        const x = [];
        const y = [];
        for (let frame = 0; frame <= 12; frame += 1) {
          const time = frame / 12;
          const progress = time * time * (3 - 2 * time);
          const arc = 4 * progress * (1 - progress);
          x.push(startX + (endX - startX) * progress - size / 2);
          y.push(startY + (endY - startY) * progress - lift * arc - size / 2);
        }
        return <div key={id}>
          <motion.div initial={{ x: x[0], y: y[0], scale: .93, opacity: 1 }}
            animate={{ x, y, scale: [.93, 1.12, .19], opacity: [1, 1, .95] }}
            transition={{
              duration: .64, ease: 'linear',
              scale: { duration: .64, times: [0, .45, 1], ease: ['easeOut', 'easeIn'] },
            }}
            onAnimationComplete={() => onComplete(id)}
            className="fixed top-0 left-0 size-[76px] overflow-hidden rounded-full border-[3px] border-[#e6bf7e] bg-[#f8ebd5] shadow-[0_8px_30px_#29160d70,0_0_0_5px_#f0c78745]">
            <MediaImage src={image} alt="" loading="eager" className="size-full object-cover" />
          </motion.div>
          <motion.div initial={{ scale: .5, opacity: 0 }} animate={{ scale: [.5, 1.65], opacity: [.9, 0] }}
            transition={{ delay: .48, duration: .16 }}
            style={{ left: endX - 23, top: endY - 23 }}
            className="fixed size-[46px] rounded-full border-[3px] border-[#e6bf7e]" />
        </div>;
      })}
    </div>,
    document.body,
  );
}
