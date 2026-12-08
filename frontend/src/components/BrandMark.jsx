import { STORE_LOGO } from '../config/storeBrand';

export default function BrandMark({ className = '' }) {
  return <img src={STORE_LOGO} alt="" className={className} draggable="false" />;
}
