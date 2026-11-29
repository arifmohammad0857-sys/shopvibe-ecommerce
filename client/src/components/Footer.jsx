import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="col-span-1 md:col-span-2">
            <Link to="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">
                S
              </span>
              ShopVibe
            </Link>
            <p className="mt-3 max-w-md text-sm text-slate-500">
              Curated modern essentials across electronics, fashion, home & living, and everyday carry. Built for quality and speed.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Shop</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              <li><Link to="/products" className="hover:text-indigo-600">All Products</Link></li>
              <li><Link to="/products?category=Electronics" className="hover:text-indigo-600">Electronics</Link></li>
              <li><Link to="/products?category=Fashion" className="hover:text-indigo-600">Fashion</Link></li>
              <li><Link to="/products?category=Home%20%26%20Living" className="hover:text-indigo-600">Home & Living</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Account</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              <li><Link to="/login" className="hover:text-indigo-600">Sign In</Link></li>
              <li><Link to="/cart" className="hover:text-indigo-600">Shopping Cart</Link></li>
              <li><Link to="/orders" className="hover:text-indigo-600">Order History</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-100 pt-6 text-center text-xs text-slate-400">
          &copy; {new Date().getFullYear()} ShopVibe. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
