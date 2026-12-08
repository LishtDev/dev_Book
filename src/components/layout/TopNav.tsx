import { BookOpen, LogOut, Search, Star } from 'lucide-react';

export type AppRoute = 'dashboard' | 'notebook' | 'favorites' | 'search';

interface TopNavProps {
  activeRoute: AppRoute;
  userEmail: string;
  onNavigate: (route: 'dashboard' | 'favorites' | 'search') => void;
  onLogout: () => void;
}

export function TopNav({
  activeRoute,
  userEmail,
  onNavigate,
  onLogout,
}: TopNavProps) {
  const isNotebooks = activeRoute === 'dashboard' || activeRoute === 'notebook';

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#3B2820] text-[#FAF6EE] border-b border-[#2B1C16]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="font-display text-xl font-semibold tracking-tight text-[#FAF6EE] hover:text-[#E2D9C8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            DevBook
          </button>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isNotebooks
                  ? 'border-[#B48454] text-[#FAF6EE]'
                  : 'border-transparent text-[#E2D9C8]/80 hover:text-[#FAF6EE]'
              }`}
            >
              Mes cahiers
            </button>
            <button
              type="button"
              onClick={() => onNavigate('favorites')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRoute === 'favorites'
                  ? 'border-[#B48454] text-[#FAF6EE]'
                  : 'border-transparent text-[#E2D9C8]/80 hover:text-[#FAF6EE]'
              }`}
            >
              Favoris
            </button>
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRoute === 'search'
                  ? 'border-[#B48454] text-[#FAF6EE]'
                  : 'border-transparent text-[#E2D9C8]/80 hover:text-[#FAF6EE]'
              }`}
            >
              Recherche
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline text-xs text-[#E2D9C8]/75 truncate max-w-[200px]">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#52382D] hover:bg-[#624336] text-xs font-medium text-[#FAF6EE] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#3B2820]/95 backdrop-blur-md border-t border-[#2B1C16] grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isNotebooks ? 'text-[#FAF6EE]' : 'text-[#E2D9C8]/65'
          }`}
        >
          <BookOpen
            className={`w-5 h-5 ${isNotebooks ? 'text-[#B48454]' : ''}`}
          />
          <span>Cahiers</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('favorites')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeRoute === 'favorites' ? 'text-[#FAF6EE]' : 'text-[#E2D9C8]/65'
          }`}
        >
          <Star
            className={`w-5 h-5 ${
              activeRoute === 'favorites' ? 'text-[#B48454]' : ''
            }`}
          />
          <span>Favoris</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('search')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeRoute === 'search' ? 'text-[#FAF6EE]' : 'text-[#E2D9C8]/65'
          }`}
        >
          <Search
            className={`w-5 h-5 ${
              activeRoute === 'search' ? 'text-[#B48454]' : ''
            }`}
          />
          <span>Recherche</span>
        </button>
      </nav>
    </>
  );
}
