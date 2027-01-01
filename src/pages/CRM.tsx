import { useState, lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  MapPinned,
  Users, 
  TrendingUp, 
  Calendar, 
  History,
  Plus,
  Search,
  Phone,
  Mail,
  Building,
  Clock,
  Download,
  Link as LinkIcon,
  Linkedin
} from "lucide-react";
import { useCRM } from "@/hooks/useCRM";
import LeadsTable from "@/components/crm/LeadsTable";
import DealsKanban from "@/components/crm/DealsKanban";
import BookingsTable from "@/components/crm/BookingsTable";
import ContactHistoryList from "@/components/crm/ContactHistoryList";
import LeadDialog from "@/components/crm/LeadDialog";
import DealDialog from "@/components/crm/DealDialog";
import SalesFunnel from "@/components/crm/SalesFunnel";
import { exportLeadsToCSV } from "@/utils/csvExport";
import { useToast } from "@/hooks/use-toast";
import { getNextStepStatus } from "@/components/crm/NextStepBadge";
import { isLinkedin } from "@/lib/linkedinDesk";

import { useAuthContext } from "@/contexts/AuthContext";
import { useProjects } from "@/hooks/useProjects";

const AdsDesk = lazy(() => import("@/components/crm/AdsDesk"));
const SalesRadar = lazy(() => import("@/components/crm/SalesRadar"));
const LinkedinDesk = lazy(() => import("@/components/crm/LinkedinDesk"));
const ToolsDesk = lazy(() => import("@/components/crm/ToolsDesk"));
const DigitalDesk = lazy(() => import("@/components/crm/DigitalDesk"));
const TenderDesk = lazy(() => import("@/components/crm/TenderDesk"));
const SalesAtlas = lazy(() => import("@/components/crm/CRMAtlas"));

type NextStepFilter = "all" | "today" | "overdue" | "missing";

const CRM = () => {
  const { leads, deals, bookings, contactHistory, stats, isLoading, deskError, createLead, addContactHistory } = useCRM();
  const { user } = useAuthContext();
  const { projects } = useProjects();
  const [tab, setTab] = useState(window.location.hash === "#narzedzia" ? "tools" : window.location.hash === "#internet" ? "digital" : window.location.hash === "#przetargi" ? "tenders" : window.location.hash === "#radar" ? "radar" : window.location.hash === "#reklamy" ? "ads" : window.location.hash === "#linkedin" ? "linkedin" : window.location.hash === "#mapa" ? "map" : "leads");
  const [atlasDeal, setAtlasDeal] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [nextStepFilter, setNextStepFilter] = useState<NextStepFilter>("all");
  const [linkedinOnly, setLinkedinOnly] = useState(false);
  const [showLeadDialog, setShowLeadDialog] = useState(false);
  const [showDealDialog, setShowDealDialog] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const { toast } = useToast();

  const switchTab = (next: string) => {
          setTab(next);
          const hash = next === "tools" ? "#narzedzia" : next === "digital" ? "#internet" : next === "tenders" ? "#przetargi" : next === "radar" ? "#radar" : next === "ads" ? "#reklamy" : next === "linkedin" ? "#linkedin" : next === "map" ? "#mapa" : "";
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + hash);
        };
  const handleExportCSV = () => {
    if (leads.length === 0) {
      toast({
        title: "Brak danych",
        description: "Nie ma leadów do eksportu",
        variant: "destructive",
      });
      return;
    }
    exportLeadsToCSV(leads);
    toast({
      title: "Eksport zakończony",
      description: `Wyeksportowano ${leads.length} leadów do pliku CSV`,
    });
  };

  const matchesNextStep = (nextStepDate: string | null, nextStep: string | null) => {
    if (nextStepFilter === "all") return true;
    if (nextStepFilter === "missing") return !nextStep;
    const status = getNextStepStatus(nextStepDate);
    if (nextStepFilter === "today") return status === "today";
    if (nextStepFilter === "overdue") return status === "overdue";
    return true;
  };

  const filteredLeads = leads.filter(
    (lead) =>
      (lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.external_url?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.company?.toLowerCase().includes(searchQuery.toLowerCase())) &&
      matchesNextStep(lead.next_step_date, lead.next_step) &&
      (!linkedinOnly || isLinkedin(lead))
  );

  const scopedLeads = linkedinOnly ? leads.filter(isLinkedin) : leads;
  const scopedDeals = linkedinOnly ? deals.filter(d => d.lead && isLinkedin(d.lead)) : deals;
  const filteredDeals = scopedDeals.filter((deal) =>
    matchesNextStep(deal.next_step_date, deal.next_step)
  );

  const linkedinCount = leads.filter(
    (lead) => isLinkedin(lead)
  ).length;

  const nextStepCounts = {
    all: scopedLeads.length + scopedDeals.length,
    today:
      scopedLeads.filter((l) => getNextStepStatus(l.next_step_date) === "today").length +
      scopedDeals.filter((d) => getNextStepStatus(d.next_step_date) === "today").length,
    overdue:
      scopedLeads.filter((l) => getNextStepStatus(l.next_step_date) === "overdue").length +
      scopedDeals.filter((d) => getNextStepStatus(d.next_step_date) === "overdue").length,
    missing:
      scopedLeads.filter((l) => !l.next_step).length +
      scopedDeals.filter((d) => !d.next_step).length,
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pl-PL", {
      style: "currency",
      currency: "PLN",
    }).format(value);
  };

  return (
    <DashboardLayout>
      <Helmet>
        <title>CRM | FOTZ Studio</title>
        <meta name="description" content="Zarządzanie relacjami z klientami" />
      </Helmet>

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold">CRM</h1>
            <p className="text-muted-foreground">Zarządzanie leadami i sprzedażą</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/growth-os">
                <LinkIcon className="h-4 w-4 mr-2" />
                Integracje i źródła
              </Link>
            </Button>
            {tab !== "tools" && tab !== "digital" && tab !== "radar" && tab !== "ads" && tab !== "linkedin" && <Button variant="outline" onClick={handleExportCSV}>
              <Download className="h-4 w-4 mr-2" />
              Eksport CSV
            </Button>}
            <Button onClick={() => setShowLeadDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Nowy lead
            </Button>
            <Button variant="outline" onClick={() => setShowDealDialog(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Nowy deal
            </Button>
          </div>
        </div>

        {tab !== "tools" && tab !== "digital" && tab !== "radar" && tab !== "ads" && tab !== "linkedin" && <>
        {/* Stats and Funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Stats Column */}
          <div className="lg:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Leady</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalLeads}</div>
                <p className="text-xs text-muted-foreground">
                  {stats.newLeads} nowych
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Deale</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalDeals}</div>
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(stats.dealsValue)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Rezerwacje</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.pendingBookings}</div>
                <p className="text-xs text-muted-foreground">
                  oczekujących
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Potwierdzone</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.confirmedBookings}</div>
                <p className="text-xs text-muted-foreground">
                  rezerwacji
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Sales Funnel */}
          <div className="lg:col-span-1">
            <SalesFunnel leads={leads} deals={deals} />
          </div>
        </div>

        {/* Next step filter bar */}
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: "all", label: "Wszystkie", count: nextStepCounts.all, className: "" },
            { id: "today", label: "Na dziś", count: nextStepCounts.today, className: "data-[active=true]:bg-orange-500 data-[active=true]:text-white data-[active=true]:border-orange-500" },
            { id: "overdue", label: "Zaległe", count: nextStepCounts.overdue, className: "data-[active=true]:bg-red-500 data-[active=true]:text-white data-[active=true]:border-red-500" },
            { id: "missing", label: "Bez next stepu", count: nextStepCounts.missing, className: "" },
          ] as const).map((f) => (
            <Button
              key={f.id}
              variant={nextStepFilter === f.id ? "default" : "outline"}
              size="sm"
              data-active={nextStepFilter === f.id}
              className={f.className}
              onClick={() => { setNextStepFilter(f.id as NextStepFilter); }}
            >
              {f.label}
              <Badge variant="secondary" className="ml-2">{f.count}</Badge>
            </Button>
          ))}
          <Button
            variant={linkedinOnly ? "default" : "outline"}
            size="sm"
            className="ml-auto"
            onClick={() => {
              setLinkedinOnly(!linkedinOnly);

            }}
          >
            <Linkedin className="h-3 w-3 mr-1" />
            Tylko LinkedIn
            <Badge variant="secondary" className="ml-2">{linkedinCount}</Badge>
          </Button>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Szukaj leadów..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>


        </>}
        {/* Tabs */}
        <Tabs value={tab} onValueChange={switchTab} className="space-y-4">
          <TabsList className="flex flex-wrap h-auto w-fit">
            <TabsTrigger value="leads" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Leady
              <Badge variant="secondary" className="ml-1">{leads.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="tenders">Przetargi i wycena</TabsTrigger>
            <TabsTrigger value="digital">FOTZ w sieci</TabsTrigger>
            <TabsTrigger value="tools">Narzędzia</TabsTrigger>
            <TabsTrigger value="radar">Radar sprzedaży</TabsTrigger>
            <TabsTrigger value="ads">Reklamy i sprzedaż</TabsTrigger>
            <TabsTrigger value="linkedin" className="flex items-center gap-2">
              <Linkedin className="h-4 w-4" /> LinkedIn
              <Badge variant="secondary">{linkedinCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="deals" className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Pipeline
              <Badge variant="secondary" className="ml-1">{deals.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="bookings" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Rezerwacje
              <Badge variant="secondary" className="ml-1">{bookings.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-2">
              <History className="h-4 w-4" />
              Historia
            </TabsTrigger>
            <TabsTrigger value="map" className="flex items-center gap-2"><MapPinned className="h-4 w-4"/>Mapa Polski</TabsTrigger>
          </TabsList>
          <TabsContent value="tools">
            <Suspense fallback={<p>Wczytuję narzędzia…</p>}>
              {user && <ToolsDesk key={user.id} userId={user.id} go={switchTab} />}
            </Suspense>
          </TabsContent>
          <TabsContent value="digital"><Suspense fallback={<p>Wczytuję raporty…</p>}>{isLoading ? <p>Wczytuję CRM…</p> : deskError || !user ? <p role="alert">Brak danych CRM.</p> : <DigitalDesk key={user.id} userId={user.id} leads={leads} deals={deals} go={switchTab}/>}</Suspense></TabsContent>
          <TabsContent value="tenders"><Suspense fallback={<p>Ładowanie przetargów…</p>}>{user && <TenderDesk key={user.id}/>}</Suspense></TabsContent>
          <TabsContent value="radar">
            <Suspense fallback={<p>Ładowanie radaru…</p>}>
              {isLoading ? <p>Ładowanie danych CRM…</p> : deskError || !user ? <p role="alert">Brak dostępu do danych kontaktowych.</p> : <SalesRadar deals={deals} key={user.id} userId={user.id} leads={leads} history={contactHistory} create={input=>createLead.mutateAsync(input)} edit={id=>{setSelectedLeadId(id);setShowLeadDialog(true)}}/>}
            </Suspense>
          </TabsContent>
          <TabsContent value="ads"><Suspense fallback={<p>Ładowanie kampanii…</p>}>{user && <AdsDesk key={user.id} open={id => {setSelectedLeadId(id);setShowLeadDialog(true)}}/>}</Suspense></TabsContent>
          <TabsContent value="linkedin">
            <Suspense fallback={<p>Ładowanie relacji…</p>}>
              {isLoading ? <p>Wczytuję dane CRM…</p> : deskError || !user ?
                <p role="alert">Nie udało się pobrać kontaktów lub historii. Odśwież stronę.</p> :
                <LinkedinDesk key={user.id} leads={leads} history={contactHistory}
                  editLead={id => { setSelectedLeadId(id); setShowLeadDialog(true); }}
                  save={(lead_id, subject, content) => addContactHistory.mutateAsync({
                    lead_id, deal_id: null, contact_type: "note", subject, content,
                    contact_date: new Date().toISOString(), created_by: user.id,
                  })} />}
            </Suspense>
          </TabsContent>
          <TabsContent value="map">
            <Suspense fallback={<p>Ładowanie mapy…</p>}>
              <SalesAtlas
                key={user?.id}
                storageId={user?.id}
                leads={leads}
                deals={deals}
                projects={projects}
                history={contactHistory}
                editLead={(id) => {
                  setSelectedLeadId(id);
                  setShowLeadDialog(true);
                }}
                editDeal={setAtlasDeal}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="leads" className="space-y-4">
            <LeadsTable 
              leads={filteredLeads} 
              isLoading={isLoading}
              onSelectLead={(id) => {
                setSelectedLeadId(id);
                setShowLeadDialog(true);
              }}
            />
          </TabsContent>

          <TabsContent value="deals" className="space-y-4">
            <DealsKanban deals={filteredDeals} leads={leads} isLoading={isLoading} />
          </TabsContent>

          <TabsContent value="bookings" className="space-y-4">
            <BookingsTable bookings={bookings} isLoading={isLoading} />
          </TabsContent>

          <TabsContent value="history" className="space-y-4">
            <ContactHistoryList 
              history={contactHistory} 
              leads={leads}
              isLoading={isLoading} 
            />
          </TabsContent>
        </Tabs>
      </div>

      <LeadDialog 
        open={showLeadDialog} 
        onOpenChange={setShowLeadDialog}
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />

      {atlasDeal && (
        <DealDialog
          open
          leads={leads}
          deal={deals.find(d => d.id === atlasDeal)}
          onOpenChange={open => { if (!open) setAtlasDeal(null); }}
        />
      )}
      <DealDialog 
        open={showDealDialog} 
        onOpenChange={setShowDealDialog}
        leads={leads}
      />
    </DashboardLayout>
  );
};

export default CRM;
