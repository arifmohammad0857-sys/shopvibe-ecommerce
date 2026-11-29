import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../utils/currency';

const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-800',
  processing: 'bg-blue-100 text-blue-800',
  shipped: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-rose-100 text-rose-800'
};

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiRequest('/orders/my')
      .then((data) => setOrders(data.orders))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-slate-900">Sign in to view your orders</h2>
        <Link to="/login" className="mt-4 inline-block text-sm font-semibold text-indigo-600">
          Sign In &rarr;
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-slate-900">My Orders</h1>

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-lg font-medium text-slate-700">No orders yet</p>
          <Link to="/products" className="mt-4 inline-block text-sm font-semibold text-indigo-600">
            Browse Products &rarr;
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => (
            <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-sm font-bold text-slate-900">Order #{order.id}</span>
                  <p className="text-xs text-slate-500">
                    Placed on {new Date(order.created_at).toLocaleDateString()} &bull; {order.shipping_address}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      STATUS_STYLES[order.status] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {order.status}
                  </span>
                  <span className="text-base font-bold text-slate-900">
                    {formatINR(order.total_amount)}
                  </span>
                </div>
              </div>

              <ul className="mt-4 divide-y divide-slate-100">
                {order.items?.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.image_url}
                        alt={item.product_name}
                        className="h-10 w-10 rounded-lg object-cover bg-slate-100"
                      />
                      <div>
                        <p className="font-medium text-slate-900">{item.product_name}</p>
                        <p className="text-xs text-slate-500">Qty: {item.quantity}</p>
                      </div>
                    </div>
                    <span className="font-medium text-slate-900">
                      {formatINR(item.price_at_order * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
