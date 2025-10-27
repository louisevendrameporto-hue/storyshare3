import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Heart, MessageSquare, Search, TrendingUp, Users, Sparkles, LogOut, User, Building2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import AuthModal from "@/components/AuthModal";
import StoryDetailModal from "@/components/StoryDetailModal";
import QuickCreateStory from "@/components/QuickCreateStory";
import CampaignStoryModal from "@/components/CampaignStoryModal";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import heroImage from "@/assets/hero-storyshare.jpg";
import storyPlaceholder from "@/assets/story-placeholder.jpg";

export default function Index() {
  const [searchQuery, setSearchQuery] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isBusinessAuth, setIsBusinessAuth] = useState(false);
  const [selectedStory, setSelectedStory] = useState<any>(null);
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<any>(null);
  const [visibleStories, setVisibleStories] = useState(6);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [allBrands, setAllBrands] = useState<string[]>([]);
  const [realStories, setRealStories] = useState<any[]>([]);
  const [loadingStories, setLoadingStories] = useState(true);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const observerTarget = useRef<HTMLDivElement>(null);

  // Stories will be loaded from database only

  const categories = [
    { name: "Tecnologia", icon: Sparkles, count: 1247 },
    { name: "Lifestyle", icon: Heart, count: 892 },
    { name: "Viagem", icon: TrendingUp, count: 634 },
    { name: "Moda", icon: Users, count: 456 }
  ];

  const handleStoryClick = (story: any) => {
    // Convert mockStory format to StoryDetailModal format
    const formattedStory = {
      id: story.id,
      title: story.title,
      content: story.excerpt + "\n\n" + "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.\n\nDuis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
      excerpt: story.excerpt,
      author_name: story.author,
      image: story.image,
      tags: story.tags,
      brand: story.tags[0],
      likes: story.likes,
      comments: story.comments,
      created_at: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString()
    };
    setSelectedStory(formattedStory);
    setStoryModalOpen(true);
  };

  // Load tags, brands and real stories from database
  useEffect(() => {
    const loadData = async () => {
      try {
        const { supabase } = await import('@/integrations/supabase/client');
        
        console.log('🔍 Carregando histórias do banco de dados...');
        
        // Carregar todas as histórias (moderação será implementada posteriormente)
        const { data: storiesData, error: storiesError } = await supabase
          .from('stories')
          .select(`
            id,
            title,
            content,
            image_url,
            tags,
            brand,
            created_at,
            profiles:user_id (
              name
            )
          `)
          .order('created_at', { ascending: false });
        
        console.log('📊 Resposta do Supabase:', { storiesData, storiesError });
        
        if (storiesError) {
          console.error('❌ Erro ao carregar histórias:', storiesError);
          toast.error('Erro ao carregar histórias. Verifique as políticas RLS no Supabase.');
        } else {
          console.log(`✅ ${storiesData?.length || 0} histórias encontradas`);
          
          if (storiesData && storiesData.length > 0) {
            const mapped = storiesData.map(story => ({
              id: story.id,
              title: story.title,
              excerpt: story.content.substring(0, 100) + '...',
              author: (story.profiles as any)?.name || 'Usuário',
              image: story.image_url || storyPlaceholder,
              likes: 0,
              comments: 0,
              tags: story.tags || []
            }));
            
            console.log('📝 Histórias mapeadas:', mapped);
            setRealStories(mapped);
          } else {
            console.warn('⚠️ Nenhuma história encontrada no banco de dados');
            setRealStories([]);
          }
        }
        
        // Carregar tags e marcas
        const { data: tagsData } = await supabase
          .from('stories')
          .select('tags, brand');
        
        if (tagsData) {
          const tagsSet = new Set<string>();
          tagsData.forEach(story => {
            if (story.tags) {
              story.tags.forEach((tag: string) => tagsSet.add(tag));
            }
          });
          setAllTags(Array.from(tagsSet));
          
          const brandsSet = new Set<string>();
          tagsData.forEach(story => {
            if (story.brand) {
              brandsSet.add(story.brand);
            }
          });
          setAllBrands(Array.from(brandsSet));
        }
      } catch (error) {
        console.error('💥 Erro crítico ao carregar dados:', error);
        toast.error('Erro ao conectar com o banco de dados');
      } finally {
        setLoadingStories(false);
      }
    };
    
    loadData();

    // Setup realtime subscription for new stories
    const setupRealtimeSubscription = async () => {
      const { supabase } = await import('@/integrations/supabase/client');
      
      console.log('🔔 Configurando Realtime para histórias...');
      
      const channel = supabase
        .channel('stories-changes')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'stories'
          },
          async (payload) => {
            console.log('🆕 Nova história detectada via Realtime:', payload);
            // Recarregar histórias quando uma nova é inserida
            loadData();
          }
        )
        .subscribe((status) => {
          console.log('📡 Status da subscrição Realtime:', status);
        });

      return () => {
        console.log('🔌 Desconectando Realtime...');
        supabase.removeChannel(channel);
      };
    };

    const unsubscribe = setupRealtimeSubscription();
    
    return () => {
      unsubscribe.then(fn => fn && fn());
    };
  }, []);

  const handleJoinCampaign = (campaignHashtag: string, campaignData: any) => {
    // Verificar se o usuário está autenticado antes de participar de uma campanha
    if (!user) {
      toast.error("Você precisa fazer login para participar de campanhas");
      setAuthModalOpen(true);
      return;
    }
    setSelectedCampaign(campaignData);
    setCampaignModalOpen(true);
  };

  const handleStoryCreated = (createdStory: any) => {
    setCreateStoryOpen(false);
    setCampaignModalOpen(false);
    setSelectedCampaign(null);
    
    // Recarregar histórias
    const loadStories = async () => {
      try {
        const { supabase } = await import('@/integrations/supabase/client');
        
        const { data: storiesData } = await supabase
          .from('stories')
          .select(`
            id,
            title,
            content,
            image_url,
            tags,
            brand,
            created_at,
            profiles:user_id (
              name
            )
          `)
          .order('created_at', { ascending: false });
        
        if (storiesData && storiesData.length > 0) {
          const mapped = storiesData.map(story => ({
            id: story.id,
            title: story.title,
            excerpt: story.content.substring(0, 100) + '...',
            author: (story.profiles as any)?.name || 'Usuário',
            image: story.image_url || storyPlaceholder,
            likes: 0,
            comments: 0,
            tags: story.tags || []
          }));
          
          setRealStories(mapped);
        }
      } catch (error) {
        console.error('Error reloading stories:', error);
      }
    };
    
    loadStories();
    
    // Abrir modal de detalhe com a história recém-criada
    setSelectedStory(createdStory);
    setStoryModalOpen(true);
  };

  const handleAuthRequiredFromStory = () => {
    setCreateStoryOpen(false);
    setAuthModalOpen(true);
  };

  // Only show real stories from database
  const allStories = realStories;
  
  // Infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && visibleStories < allStories.length) {
          setVisibleStories(prev => Math.min(prev + 3, allStories.length));
        }
      },
      { threshold: 0.1 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [visibleStories, allStories.length]);

  return (
    <div className="min-h-screen bg-gradient-subtle">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur-lg sticky top-0 z-50 shadow-elegant">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-8 w-8 text-primary" />
              <h1 className="text-2xl font-bold text-foreground">
                StoryShare
              </h1>
            </div>
            
            {/* Menu de navegação - apenas para usuários consumidores logados */}
            {user && user.user_metadata?.account_type !== 'business' && (
              <nav className="hidden md:flex items-center gap-6">
                <a href="#explorar" className="text-sm font-medium hover:text-primary transition-colors">Explorar</a>
                <Link to="/my-stories" className="text-sm font-medium hover:text-primary transition-colors">Minhas Histórias</Link>
              </nav>
            )}

            <div className="flex items-center gap-3">
              {user ? (
                <>
                  {user.user_metadata?.account_type === 'business' && (
                    <Button variant="default" size="sm" onClick={() => navigate('/dashboard')} className="bg-[#617e8a] hover:bg-[#556d78]">
                      <Building2 className="h-4 w-4 mr-2" />
                      Dashboard
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => navigate('/profile')}>
                    <User className="h-4 w-4 mr-2" />
                    Perfil
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => signOut()}>
                    <LogOut className="h-4 w-4 mr-2" />
                    Sair
                  </Button>
                </>
              ) : (
                <>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      setIsBusinessAuth(true);
                      setAuthModalOpen(true);
                    }}
                  >
                    Acesso Empresas
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => {
                      setIsBusinessAuth(false);
                      setAuthModalOpen(true);
                    }}
                  >
                    Entrar
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary-glow/10" />
        <div className="container mx-auto px-4 py-20 relative">
          <div className="max-w-4xl mx-auto space-y-12">
            <div className="space-y-6 text-center animate-slide-up">
              <Badge className="bg-primary/10 text-primary border-primary/20">
                <Sparkles className="h-3 w-3 mr-1" />
                Plataforma de Histórias de Marcas
              </Badge>
              
              <h2 className="text-5xl md:text-6xl font-bold leading-tight">
                Compartilhe Sua História
              </h2>
              
              <p className="text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Conecte-se com marcas que você ama. Compartilhe experiências reais.
                Inspire milhares de pessoas com suas histórias autênticas.
              </p>


              <div className="flex items-center gap-8 pt-4 justify-center">
                <div>
                  <div className="text-3xl font-bold">10K+</div>
                  <div className="text-sm text-muted-foreground">Histórias</div>
                </div>
                <div>
                  <div className="text-3xl font-bold">5K+</div>
                  <div className="text-sm text-muted-foreground">Autores</div>
                </div>
                <div>
                  <div className="text-3xl font-bold">100+</div>
                  <div className="text-sm text-muted-foreground">Marcas</div>
                </div>
              </div>
            </div>

            <div className="animate-scale-in max-w-2xl mx-auto relative">
              {/* Background Story Cards */}
              <div className="absolute inset-0 -z-10 overflow-hidden">
                <div className="absolute -top-8 -left-12 w-64 opacity-20 blur-sm rotate-6">
                  <Card className="p-4 bg-card border-border">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 rounded-full bg-primary/20" />
                      <div className="text-sm font-medium">João Silva</div>
                    </div>
                    <div className="h-32 bg-muted/50 rounded-md mb-2" />
                    <div className="space-y-1">
                      <div className="h-3 bg-muted/50 rounded" />
                      <div className="h-3 bg-muted/50 rounded w-3/4" />
                    </div>
                  </Card>
                </div>
                
                <div className="absolute -bottom-8 -right-12 w-64 opacity-20 blur-sm -rotate-6">
                  <Card className="p-4 bg-card border-border">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 rounded-full bg-primary/20" />
                      <div className="text-sm font-medium">Maria Costa</div>
                    </div>
                    <div className="h-32 bg-muted/50 rounded-md mb-2" />
                    <div className="space-y-1">
                      <div className="h-3 bg-muted/50 rounded" />
                      <div className="h-3 bg-muted/50 rounded w-2/3" />
                    </div>
                  </Card>
                </div>

                <div className="absolute top-1/2 -left-16 w-56 opacity-15 blur-sm -rotate-12">
                  <Card className="p-3 bg-card border-border">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-6 h-6 rounded-full bg-primary/20" />
                      <div className="text-xs font-medium">Ana Lima</div>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 bg-muted/50 rounded" />
                      <div className="h-2 bg-muted/50 rounded w-5/6" />
                    </div>
                  </Card>
                </div>
              </div>

              <Card className="p-6 shadow-elegant bg-card/95 backdrop-blur-md border-border relative z-10">
                <div className="space-y-4">
                  <div className="text-center space-y-1">
                    <h3 className="text-xl font-bold text-primary">
                      Compartilhe Sua História
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Conecte-se com marcas e inspire outras pessoas
                    </p>
                  </div>

                  <div className="space-y-3">
                    {/* Story Title - Full Width */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Título da História *</label>
                      <Input
                        type="text"
                        placeholder="Minha experiência incrível com..."
                        className="w-full h-9"
                      />
                    </div>

                    {/* Two Column Layout */}
                    <div className="grid grid-cols-2 gap-3">
                      {/* Brand */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Marca *</label>
                        <Input
                          type="text"
                          placeholder="Nike, Apple..."
                          className="w-full h-9"
                        />
                      </div>

                      {/* Story Type */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Tipo *</label>
                        <select className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm">
                          <option value="">Selecione</option>
                          <option value="review">Avaliação</option>
                          <option value="testimonial">Depoimento</option>
                          <option value="unboxing">Unboxing</option>
                          <option value="experience">Experiência</option>
                        </select>
                      </div>

                      {/* Tags */}
                      <div className="space-y-1.5 col-span-2">
                        <label className="text-xs font-medium">Tags</label>
                        <Input
                          type="text"
                          placeholder="Digite e pressione Enter para adicionar"
                          className="w-full h-9"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const input = e.currentTarget;
                              const tag = input.value.trim();
                              if (tag) {
                                toast.success(`Tag "${tag}" adicionada!`);
                                input.value = '';
                              }
                            }
                          }}
                        />
                        <p className="text-xs text-muted-foreground">Ex: tecnologia, lifestyle, review</p>
                      </div>

                      {/* Rating */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Avaliação</label>
                        <div className="flex gap-1 items-center h-9">
                          {[1, 2, 3, 4, 5].map((heart) => (
                            <button
                              key={heart}
                              type="button"
                              onClick={() => setRating(heart)}
                              onMouseEnter={() => setHoveredRating(heart)}
                              onMouseLeave={() => setHoveredRating(0)}
                              className="transition-colors"
                            >
                              <Heart 
                                className={`h-5 w-5 ${
                                  heart <= (hoveredRating || rating)
                                    ? 'fill-primary text-primary' 
                                    : 'text-muted-foreground'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Date */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Data</label>
                        <Input type="date" className="w-full h-9" />
                      </div>

                      {/* Privacy */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Privacidade *</label>
                        <select className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm">
                          <option value="public">Público</option>
                          <option value="brand-only">Apenas Marca</option>
                          <option value="private">Privado</option>
                        </select>
                      </div>
                    </div>

                    {/* Story Input - Full Width */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Sua História *</label>
                      <textarea
                        placeholder="Conte sua experiência em detalhes..."
                        className="w-full h-20 px-3 py-2 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>

                    {/* File Upload - Compact */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium">Fotos/Vídeos</label>
                      <div className="border-2 border-dashed border-input rounded-lg p-3 text-center hover:border-primary transition-colors cursor-pointer">
                        <input
                          type="file"
                          multiple
                          accept="image/*,video/*"
                          className="hidden"
                          id="file-upload"
                        />
                        <label htmlFor="file-upload" className="cursor-pointer flex items-center justify-center gap-2">
                          <Sparkles className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            Adicionar mídia (PNG, JPG, MP4)
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Terms Checkbox */}
                    <div className="flex items-start gap-2">
                      <input type="checkbox" id="terms" className="mt-0.5" />
                      <label htmlFor="terms" className="text-xs text-muted-foreground">
                        Concordo com os termos de uso *
                      </label>
                    </div>

                    {/* Submit Button */}
                    <Button 
                      className="w-full gradient-primary shadow-glow" 
                      size="sm"
                      onClick={() => {
                        if (!user) {
                          toast.error("Você precisa fazer login para publicar uma história");
                          setAuthModalOpen(true);
                        } else {
                          toast.success("História publicada com sucesso!");
                        }
                      }}
                    >
                      Publicar História
                      <Sparkles className="ml-2 h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Active Campaigns Section */}
      <section className="bg-gradient-to-br from-primary/5 via-transparent to-primary-glow/5 border-y">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <Badge className="bg-primary/10 text-primary border-primary/20 mb-2 text-xs">
                <Sparkles className="h-3 w-3 mr-1" />
                Campanhas Ativas
              </Badge>
              <h3 className="text-xl font-bold mb-1">Participe das Campanhas</h3>
              <p className="text-sm text-muted-foreground">Marcas que estão buscando suas histórias agora</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Campaign 1 */}
            <Card className="group hover:shadow-elegant transition-all duration-300 cursor-pointer border border-primary/10">
              <div className="p-3 space-y-2">
                <div className="flex items-start justify-between mb-2 gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-primary/20">
                      <img
                        src="https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=100"
                        alt="Apple"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Apple</p>
                      <h4 className="font-bold text-sm">Summer Collection</h4>
                      <p className="text-xs text-muted-foreground">#SummerVibes2024</p>
                    </div>
                  </div>
                  <Badge className="bg-green-500 text-white text-xs flex-shrink-0">Ativa</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  Share your favorite summer moments with our new collection and win amazing prizes!
                </p>
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-primary">342</span>
                    <span className="text-muted-foreground"> / 500</span>
                  </div>
                  <Badge variant="outline" className="text-xs">🎁 $600</Badge>
                </div>
                <div className="w-full bg-muted rounded-full h-1">
                  <div className="bg-primary h-1 rounded-full" style={{ width: '68%' }} />
                </div>
                <Button size="sm" className="w-full gradient-primary shadow-glow text-xs" onClick={() => handleJoinCampaign("SummerVibes2024", {
                  hashtag: "SummerVibes2024",
                  title: "Summer Collection Stories",
                  description: "Share your favorite summer moments with our new collection",
                  endDate: "2024-08-31",
                  targetStories: 500,
                  collectedStories: 342,
                  participants: 267
                })}>
                  Participar
                  <Sparkles className="ml-1 h-3 w-3" />
                </Button>
              </div>
            </Card>

            {/* Campaign 2 */}
            <Card className="group hover:shadow-elegant transition-all duration-300 cursor-pointer border border-primary/10">
              <div className="p-3 space-y-2">
                <div className="flex items-start justify-between mb-2 gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-primary/20">
                      <img
                        src="https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=100"
                        alt="Tesla"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Tesla</p>
                      <h4 className="font-bold text-sm">Sustainability Journey</h4>
                      <p className="text-xs text-muted-foreground">#EcoFriendly</p>
                    </div>
                  </div>
                  <Badge className="bg-green-500 text-white text-xs flex-shrink-0">Ativa</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  Tell us how our eco-friendly products make a difference in your life.
                </p>
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-primary">89</span>
                    <span className="text-muted-foreground"> / 200</span>
                  </div>
                  <Badge variant="outline" className="text-xs">🎁 $200</Badge>
                </div>
                <div className="w-full bg-muted rounded-full h-1">
                  <div className="bg-primary h-1 rounded-full" style={{ width: '45%' }} />
                </div>
                <Button size="sm" className="w-full gradient-primary shadow-glow text-xs" onClick={() => handleJoinCampaign("EcoFriendly", {
                  hashtag: "EcoFriendly",
                  title: "Sustainability Journey",
                  description: "Tell us how our eco-friendly products make a difference in your life",
                  endDate: "2024-09-15",
                  targetStories: 200,
                  collectedStories: 89,
                  participants: 76
                })}>
                  Participar
                  <Sparkles className="ml-1 h-3 w-3" />
                </Button>
              </div>
            </Card>

            {/* Campaign 3 */}
            <Card className="group hover:shadow-elegant transition-all duration-300 cursor-pointer border border-primary/10">
              <div className="p-3 space-y-2">
                <div className="flex items-start justify-between mb-2 gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-primary/20">
                      <img
                        src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=100"
                        alt="Nike"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Nike</p>
                      <h4 className="font-bold text-sm">Back to School</h4>
                      <p className="text-xs text-muted-foreground">#BackToSchool2024</p>
                    </div>
                  </div>
                  <Badge className="bg-blue-500 text-white text-xs flex-shrink-0">Finalizada</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  Share your back-to-school experiences with our products.
                </p>
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-green-600">300</span>
                    <span className="text-muted-foreground"> / 300</span>
                  </div>
                  <Badge variant="outline" className="bg-green-100 text-green-800 text-xs">✓ Completa</Badge>
                </div>
                <div className="w-full bg-muted rounded-full h-1">
                  <div className="bg-green-600 h-1 rounded-full" style={{ width: '100%' }} />
                </div>
                <Button size="sm" className="w-full text-xs" variant="outline" disabled>
                  Encerrada
                </Button>
              </div>
            </Card>
          </div>

          <div className="flex justify-center mt-4">
            <Button size="sm" variant="outline">
              Ver Todas
              <TrendingUp className="ml-2 h-3 w-3" />
            </Button>
          </div>
        </div>
      </section>

      {/* Stories Grid */}
      <section className="container mx-auto px-4 py-12">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-3xl font-bold mb-2">Histórias em Destaque</h3>
            <p className="text-muted-foreground">Descubra experiências reais de pessoas reais</p>
          </div>
          <Button variant="outline">Ver Todas</Button>
        </div>

        {/* Search and Filters */}
        <div className="mb-8 bg-card/50 backdrop-blur-sm rounded-lg border p-4">
          <div className="max-w-2xl mx-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Buscar histórias, marcas, autores..."
                className="pl-10 h-9 text-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-1.5 mt-3">
              {categories.map((category) => {
                const Icon = category.icon;
                return (
                  <Button
                    key={category.name}
                    variant="outline"
                    size="sm"
                    className="rounded-full h-7 text-xs px-3"
                  >
                    <Icon className="h-3 w-3 mr-1" />
                    {category.name}
                    <Badge variant="secondary" className="ml-1.5 text-xs px-1.5 py-0">
                      {category.count}
                    </Badge>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
          {loadingStories ? (
            <div className="col-span-full text-center py-12">
              <p className="text-muted-foreground">Carregando histórias...</p>
            </div>
          ) : (
            allStories.slice(0, visibleStories).map((story, index) => (
              <Card 
                key={story.id} 
                className="group overflow-hidden hover:shadow-elegant transition-all duration-300 cursor-pointer animate-slide-up"
                style={{ animationDelay: `${index * 100}ms` }}
                onClick={() => handleStoryClick(story)}
              >
              <div className="relative overflow-hidden aspect-[4/3]">
                <img
                  src={story.image}
                  alt={story.title}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </div>

              <div className="p-6 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {story.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>

                <h4 className="font-bold text-lg line-clamp-2 group-hover:text-primary transition-colors">
                  {story.title}
                </h4>
                
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {story.excerpt}
                </p>

                <div className="flex items-center justify-between pt-4 border-t">
                  <span className="text-sm font-medium">{story.author}</span>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Heart className="h-4 w-4" />
                      <span>{story.likes}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MessageSquare className="h-4 w-4" />
                      <span>{story.comments}</span>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          ))
          )}
        </div>

        {/* Invisible target for infinite scroll */}
        {visibleStories < allStories.length && (
          <div ref={observerTarget} className="h-20 flex items-center justify-center mt-12">
            <div className="animate-pulse text-muted-foreground">Carregando mais histórias...</div>
          </div>
        )}
      </section>

      {/* CTA Section */}
      <section className="border-t bg-gradient-subtle">
        <div className="container mx-auto px-4 py-20">
          <Card className="gradient-primary text-primary-foreground p-12 text-center shadow-elegant">
            <div className="max-w-3xl mx-auto space-y-6">
              <h3 className="text-4xl font-bold">Pronto para Compartilhar Sua História?</h3>
              <p className="text-lg opacity-90">
                Junte-se a milhares de pessoas compartilhando experiências autênticas com suas marcas favoritas.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
                <Button size="lg" variant="secondary" className="shadow-lg">
                  Criar Minha História
                  <Sparkles className="ml-2 h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" className="bg-white/10 hover:bg-white/20 border-white/30">
                  Saber Mais
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-card">
        <div className="container mx-auto px-4 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-6 w-6 text-primary" />
                <span className="font-bold text-lg">StoryShare</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Conectando pessoas com marcas através de histórias autênticas.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Plataforma</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#explorar" className="hover:text-primary transition-colors">Explorar</a></li>
                <li><a href="#categorias" className="hover:text-primary transition-colors">Categorias</a></li>
                <li><Link to="/about" className="hover:text-primary transition-colors">Sobre Nós</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Empresas</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-primary transition-colors">Para Marcas</a></li>
                <li><a href="#" className="hover:text-primary transition-colors">Campanhas</a></li>
                <li><a href="#" className="hover:text-primary transition-colors">Analytics</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4">Suporte</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-primary transition-colors">Ajuda</a></li>
                <li><a href="#" className="hover:text-primary transition-colors">Privacidade</a></li>
                <li><a href="#" className="hover:text-primary transition-colors">Termos</a></li>
              </ul>
            </div>
          </div>

          <div className="border-t mt-12 pt-8 text-center text-sm text-muted-foreground">
            <p>© 2024 StoryShare. Todos os direitos reservados.</p>
          </div>
        </div>
      </footer>

      <AuthModal 
        open={authModalOpen} 
        onOpenChange={(open) => {
          setAuthModalOpen(open);
          if (!open) setIsBusinessAuth(false);
        }}
        authMode={isBusinessAuth ? 'business' : 'consumer'}
      />
      <StoryDetailModal 
        story={selectedStory} 
        open={storyModalOpen} 
        onOpenChange={setStoryModalOpen} 
      />
      
      {/* Create Story Modal */}
      <Dialog open={createStoryOpen} onOpenChange={setCreateStoryOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <QuickCreateStory 
            onStoryCreated={handleStoryCreated}
            onAuthRequired={handleAuthRequiredFromStory}
          />
        </DialogContent>
      </Dialog>

      {/* Campaign Story Modal */}
      {selectedCampaign && (
        <CampaignStoryModal
          open={campaignModalOpen}
          onOpenChange={setCampaignModalOpen}
          campaign={selectedCampaign}
          onStoryCreated={handleStoryCreated}
          allTags={allTags}
          allBrands={allBrands}
        />
      )}
    </div>
  );
}
