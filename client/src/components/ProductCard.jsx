import { Link } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatINR } from '../utils/currency';

export default function ProductCard({ product }) {
  const { addItem } = useCart();

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <Link to={`/products/${product.id}`} className="relative aspect-square overflow-hidden bg-slate-100">
        <img
          src={product.image_url}
          alt={product.name}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          loading="lazy"
        />
        {product.stock === 0 && (
          <span className="absolute top-3 left-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white">
            Out of Stock
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <span className="text-xs font-medium tracking-wide text-indigo-600 uppercase">
          {product.category}
        </span>
        <Link
          to={`/products/${product.id}`}
          className="mt-1 line-clamp-1 text-base font-semibold text-slate-900 hover:text-indigo-600"
        >
          {product.name}
        </Link>
        <p className="mt-1 line-clamp-2 flex-1 text-sm text-slate-500">
          {product.description}
        </p>
        <div className="mt-4 flex items-center justify-between pt-2">
          <span className="text-lg font-bold text-slate-900">{formatINR(product.price)}</span>
          <button
            onClick={() => addItem(product, 1)}
            disabled={product.stock === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
