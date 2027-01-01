import type { ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import SalesAtlas, { type Bid, type GeoHints } from "./SalesAtlas";

export default function CRMAtlas(props: ComponentProps<typeof SalesAtlas>) {
  const query = useQuery({
    queryKey: ["crm-atlas", props.storageId],
    enabled: !!props.storageId,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_atlas")
        .select("key,payload")
        .or("key.eq.locations,key.like.bid:*")
        .order("key");
      if (error) throw error;
      const bids = data
        .filter((x) => x.key.startsWith("bid:"))
        .map((x) => x.payload as unknown as Bid);
      const hints = data.find((x) => x.key === "locations")
        ?.payload as unknown as GeoHints | undefined;
      return { bids, hints };
    },
  });
  if (query.isPending) return <p>Wczytywanie mapy CRM…</p>;
  return (
    <>
      {query.isError && (
        <p role="alert">
          Błąd odczytu dodatkowych ogłoszeń i lokalizacji.{" "}
          <button onClick={() => query.refetch()}>Spróbuj ponownie</button>
        </p>
      )}
      <SalesAtlas {...props} {...query.data} />
    </>
  );
}
