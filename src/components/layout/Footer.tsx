import Image from "next/image"

export function Footer() {
  return (
    <footer className="mt-auto border-t bg-white/90 py-8 backdrop-blur-md">
      <div className="container mx-auto flex flex-col items-center gap-5 px-4 text-center text-sm text-gray-500 sm:flex-row sm:justify-between sm:text-left">
        <Image
          src="/images/honeygroup-logo.jpg"
          alt="Logo Honey Group"
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-full object-contain"
        />
        <div>
          <p className="mb-2">
            © {new Date().getFullYear()} HoneyMeet – Honey Group
          </p>
          <p className="text-xs">
            Plateforme de rencontre internationale • Support Mobile Money Madagascar
          </p>
          <p className="mt-1 text-xs text-gray-400">
            MVola • Orange Money • Airtel Money • Stripe
          </p>
        </div>
      </div>
    </footer>
  );
}
