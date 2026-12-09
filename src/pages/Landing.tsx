import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Image,
  Languages,
  PenTool,
  Wifi,
  Palette,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

const Landing = () => {
  const { t } = useTranslation('common');
  const navigate = useNavigate();

  const features = [
    {
      icon: FileText,
      key: 'reportBuilder',
    },
    {
      icon: Image,
      key: 'photoAnnotation',
    },
    {
      icon: Languages,
      key: 'multilingual',
    },
    {
      icon: PenTool,
      key: 'signatures',
    },
    {
      icon: Wifi,
      key: 'offline',
    },
    {
      icon: Palette,
      key: 'branding',
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-secondary/20">
      {/* Header */}
      <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center">
            <Logo className="h-8" />
          </div>
          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            <Button variant="ghost" onClick={() => navigate('/auth')}>
              {t('nav.signIn')}
            </Button>
            <Button onClick={() => navigate('/auth?mode=signup')} className="hidden sm:flex">
              {t('nav.signUp')}
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 md:py-32">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <div className="inline-block px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
            {t('app.tagline')}
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {t('hero.title')}
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
            {t('hero.subtitle')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <Button
              size="lg"
              onClick={() => navigate('/auth?mode=signup')}
              className="bg-gradient-to-r from-primary to-primary-dark hover:opacity-90 transition-all shadow-lg hover:shadow-xl text-lg h-14 px-8 group"
            >
              {t('hero.cta')}
              <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="text-lg h-14 px-8 border-2"
            >
              {t('hero.secondary')}
            </Button>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="container mx-auto px-4 py-20 bg-gradient-to-b from-transparent to-background">
        <div className="max-w-6xl mx-auto">
          <div className="text-center space-y-4 mb-16">
            <h2 className="text-3xl md:text-4xl font-bold">{t('features.title')}</h2>
            <p className="text-lg text-muted-foreground">{t('features.subtitle')}</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.key}
                  className="group p-6 rounded-2xl border bg-card hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
                >
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <Icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">
                    {t(`features.${feature.key}.title`)}
                  </h3>
                  <p className="text-muted-foreground">
                    {t(`features.${feature.key}.description`)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto bg-gradient-to-br from-primary via-primary to-primary-dark rounded-3xl p-12 text-center text-white relative overflow-hidden shadow-2xl">
          <div className="absolute inset-0 bg-grid-white/10" />
          <div className="relative z-10 space-y-6">
            <h2 className="text-3xl md:text-4xl font-bold">
              {t('cta.title')}
            </h2>
            <p className="text-lg text-white/90 max-w-2xl mx-auto">
              {t('cta.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Button
                size="lg"
                onClick={() => navigate('/auth?mode=signup')}
                variant="secondary"
                className="text-lg h-14 px-8 bg-white text-primary hover:bg-white/90"
              >
                {t('hero.cta')}
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
            <div className="flex items-center justify-center gap-6 pt-8 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5" />
                <span>{t('cta.trial')}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5" />
                <span>{t('cta.noCard')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-muted/50 py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center">
              <Logo className="h-6" />
            </div>
            <p className="text-sm text-muted-foreground">
              © 2025 Propspect Pro. {t('app.tagline')}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
