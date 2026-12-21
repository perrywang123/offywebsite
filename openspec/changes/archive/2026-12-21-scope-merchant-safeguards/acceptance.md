# Local review of merchant safeguards

Compared the local candidate with 5a8c105 and 2a2c558. In a simulated provider matrix of 12 destinations, both checkout intents and six response combinations, 5a8c105 returned all 144 links. The stricter 2a2c558 rejected 18 deliberately conflicting responses. The candidate returned all 144 links and emitted exactly 18 mismatch observations. These synthetic counts do not estimate real customer failure rates.

A separate exercise used live product reads, an injected cart response and an isolated SQLite database. The GB request with a USD cart produced one shopify_market_mismatch event and a redirect_ready result. An invalid paid SWAN QUEEN gift still fails gift validation. The existing stale-destination check still precedes cart creation.

Local feeds returned 29 US, 27 GB and 27 SG offers at review time. The browser showed the market selector on the GB link, retained the campaign query after choosing the original destination, and displayed both purchase buttons. The current gurardian-angel address resolved without a redirect. The fable page had no purchase buttons. WILD SWEETIE retained its replenishment date and purchase controls.

No real Shopify carts or orders were created. No deployment was performed.
