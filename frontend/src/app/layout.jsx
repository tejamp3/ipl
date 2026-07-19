import './globals.css';

export const metadata = {
  title: 'Auction Arena — Cricket Auction Game',
  description:
    'Host a real-time multiplayer cricket auction with friends: pick a franchise, bid live, and simulate who wins the season.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
