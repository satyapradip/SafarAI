import {
  isTestFixtureSource,
  stationFilterQuerySchema,
  TripItineraryResponseSchema,
  type AssistantQueryRequest,
  type AssistantQueryResponse,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../middleware/error.middleware.js';
import {
  findAccessibleIntent,
  findCachedItinerary,
  getOwnedTrip,
  isIntentSessionId,
} from './trip-access.service.js';
import { stationService } from './station.service.js';
import { travelGuidance } from './travel-language.js';

function topicFor(text: string) {
  const travel =
    /trip|travel|route|charg|station|drive|driving|vehicle|petrol|diesel|fuel|battery|bay|hold|safarai|यात्रा|बैटरी|चार्ज|स्टेशन|पेट्रोल|ईंधन|मार्ग|रास्ता/i.test(
      text
    );
  if (!travel && /price of|cost of|available for|range of/i.test(text)) return 'other';
  if (/reach|range|battery|charge level|reserve|बैटरी|पहुँच|रेंज|रिज़र्व/i.test(text))
    return 'reach';
  if (
    /\bbays?\b|availability|\bhold\b|free now|उपलब्ध|खाली|होल्ड/i.test(text) ||
    (travel && /available/i.test(text))
  )
    return 'bay';
  if (/cost|price|tariff|expense|fuel|किराया|खर्च|लागत|कीमत|ईंधन/i.test(text)) return 'cost';
  if (/traffic|यातायात|ट्रैफिक/i.test(text)) return 'traffic';
  if (
    /stop|restroom|food|dhaba|safety|scam|advisory|warnings|शौचालय|ढाबा|सुरक्षा|विश्राम/i.test(text)
  )
    return 'stops';
  if (
    /(nearest|nearby|पास).*(charg|station|चार्ज)|(?:charg|station|चार्ज).*?(nearest|nearby|पास)/i.test(
      text
    )
  )
    return 'nearby';
  if (
    /trip|travel|journey|distance|route|plan|vehicle|charger|station|सफ़र|सफर|यात्रा|चार्ज|मार्ग|रास्ता|दूरी|वाहन/i.test(
      text
    )
  )
    return 'trip';
  return 'other';
}

export async function ownedTravelRecord(id: string, user: string) {
  let vehicleId: string | undefined;
  let label: string;
  let recordedAt: string;
  let session: string | null;
  if (isIntentSessionId(id)) {
    const stored = await findAccessibleIntent(id, user);
    if (!stored || stored.ownerUserId !== user) throw new NotFoundError('Trip');
    const { intent, createdAt } = stored.response;
    label = intent.origin.name + ' → ' + intent.destination.name;
    vehicleId = intent.evParams?.savedVehicleId;
    recordedAt = createdAt;
    session = id;
  } else {
    const trip = await getOwnedTrip(id, user);
    label = trip.startLocationName + ' → ' + trip.endLocationName;
    vehicleId = trip.vehicleId ?? undefined;
    recordedAt = trip.updatedAt.toISOString();
    session = trip.sourceIntentId;
  }
  return { label, vehicleId, recordedAt, session };
}

async function loadTrip(id: string, user: string, needsPlan: boolean) {
  const { label, vehicleId, recordedAt, session } = await ownedTravelRecord(id, user);
  if (!needsPlan) return { label, recordedAt, vehicle: null, plan: null };
  // A recorded journey can refer to an earlier guest intent.
  const ownedPlan =
    session &&
    (session === id || (await findAccessibleIntent(session, user))?.ownerUserId === user);
  const vehicle = vehicleId
    ? await prisma.vehicle.findFirst({
        where: { id: vehicleId, userId: user },
        select: { make: true, model: true },
      })
    : null;
  const result =
    session && ownedPlan
      ? TripItineraryResponseSchema.safeParse(await findCachedItinerary(session, user))
      : null;
  const plan =
    result?.success && result.data.tripId === session && !result.data.corridorDataOrigin
      ? result.data
      : null;
  return { label, recordedAt, vehicle, plan };
}

type Translate = (english: string, hindi: string) => string;
type TravelTrip = Awaited<ReturnType<typeof loadTrip>> | null;

async function bayAnswer(stationId: string | undefined, say: Translate) {
  let answer: string;
  const station = stationId ? await stationService.getStationById(stationId) : null;
  const observation =
    station && !isTestFixtureSource(station.provenance.sourceName) ? station.availability : null;
  const source = observation?.provenance;
  if (
    observation?.freshness === 'FRESH' &&
    source?.observedAt &&
    !isTestFixtureSource(source.sourceName) &&
    observation.state !== 'UNKNOWN' &&
    (observation.state !== 'AVAILABLE' || observation.availableCount !== 0)
  ) {
    answer =
      say('Station report', 'स्टेशन रिपोर्ट') +
      ' (' +
      source.sourceName +
      ', ' +
      source.observedAt +
      '): ' +
      observation.state +
      (observation.state !== 'AVAILABLE' || observation.availableCount === null
        ? '.'
        : ' · ' + observation.availableCount + say(' bays reported free.', ' खाली बे बताए गए।'));
  } else {
    answer = say(
      'Current bay availability is unknown. Open a station and check for a fresh operator observation.',
      'अभी बे की उपलब्धता अज्ञात है। स्टेशन खोलकर ऑपरेटर की ताज़ा रिपोर्ट देखें।'
    );
  }
  answer +=
    ' ' +
    say(
      'A SafarAI hold does not confirm an operator reservation.',
      'SafarAI होल्ड ऑपरेटर की पुष्टि नहीं है।'
    );
  return answer;
}

async function nearbyAnswer(request: AssistantQueryRequest, say: Translate) {
  const location = request.currentLocation;
  const stations = location
    ? await stationService.listStations(
        stationFilterQuerySchema.parse({ ...location, radiusKm: 25, limit: 5 })
      )
    : [];
  const found = stations.find((station) => !isTestFixtureSource(station.provenance.sourceName));
  return found
    ? found.name +
      ' · ' +
      found.provenance.sourceName +
      ' (' +
      found.provenance.fetchedAt +
      '). ' +
      say(
        'Station directory result. Check the connector and current availability in station details.',
        'स्टेशन निर्देशिका का परिणाम। कनेक्टर और उपलब्धता स्टेशन विवरण में देखें।'
      )
    : say(
        'Share your location or search for a station by name in Charging stations.',
        'स्थान साझा करें या चार्जिंग स्टेशन में नाम से खोजें।'
      );
}

function reachAnswer(request: AssistantQueryRequest, trip: TravelTrip, say: Translate) {
  const { query, language, stationId } = request;
  let answer: string;
  // An arbitrary percentage in a question can conflict with the plan. Never infer present reachability from it.
  const plan = trip?.plan;
  const charging = plan?.charging.status === 'READY' ? plan.charging.data : null;
  const choices =
    charging?.outcome === 'STOPS_PLANNED'
      ? charging.stops
      : charging?.outcome === 'COMPATIBILITY_UNKNOWN'
        ? charging.candidates
        : [];
  const matches = choices.filter(
    (candidate) =>
      !isTestFixtureSource(candidate.provenance.sourceName) &&
      (stationId
        ? candidate.stationId === stationId
        : query.toLocaleLowerCase().includes(candidate.stationName.toLocaleLowerCase()))
  );
  const stop = matches.length === 1 ? matches[0] : undefined;
  const statedCharge = query.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत)/i);
  const sameCharge = !statedCharge || Number(statedCharge[1]) === plan?.startingSocPercent;
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  if (
    sameCharge &&
    trip?.vehicle &&
    stop &&
    plan?.energyAssessment?.terrain === 'MODELLED' &&
    plan.startingSocPercent !== undefined &&
    plan.planningPolicy
  ) {
    answer =
      say('Saved plan scenario', 'सहेजी गई योजना का अनुमान') +
      ': ' +
      trip.vehicle.make +
      ' ' +
      trip.vehicle.model +
      ', ' +
      plan.startingSocPercent +
      '% → ' +
      stop.stationName +
      ', ' +
      format.format(stop.routeDistanceMeters / 1000) +
      ' km, ' +
      say('estimated arrival', 'अनुमानित आगमन') +
      ' ' +
      format.format(stop.arrivalSocPercent.value) +
      '%, ' +
      say('reserve', 'रिज़र्व') +
      ' ' +
      plan.planningPolicy.minimumArrivalSocPercent.value +
      '%. ' +
      say(
        'This is the route projection. Replan with your current battery and the road approach to the station.',
        'यह मुख्य मार्ग का अनुमान है। अभी की बैटरी और स्टेशन तक पहुँचने के रास्ते से फिर योजना बनाएं।'
      );
    if (charging?.outcome === 'COMPATIBILITY_UNKNOWN')
      answer +=
        ' ' +
        say(
          'This station is an unconfirmed candidate. Connector compatibility and the access road must be verified before relying on it.',
          'यह स्टेशन अपुष्ट विकल्प है। इस पर निर्भर होने से पहले कनेक्टर और स्टेशन तक का रास्ता जाँचें।'
        );
  } else {
    answer = say(
      'I cannot confirm you can reach this charger. Select the EV and charger and replan with your current charge. The routed leg, modeled energy and arrival reserve are needed.',
      'चार्जर तक पहुँचने की पुष्टि नहीं है। ईवी और चार्जर चुनें और अभी की बैटरी भरें। रास्ते की दूरी, ऊर्जा का अनुमान और आगमन रिज़र्व चाहिए।'
    );
  }
  return answer;
}

async function costAnswer(stationId: string | undefined, say: Translate) {
  let answer: string;
  answer = say(
    'Trip cost is unknown without consumption and a verified rate. The trip calculator accepts kWh/100 km and ₹/kWh for an EV, or km/L and ₹/L for petrol.',
    'खपत और दर के बिना यात्रा खर्च अज्ञात है। कैलकुलेटर में ईवी के लिए kWh/100 km और ₹/kWh, या पेट्रोल के लिए km/L और ₹/L भरें।'
  );
  if (stationId) {
    const station = await stationService.getStationById(stationId);
    const source = station.provenance;
    if (!isTestFixtureSource(source.sourceName)) {
      const tariffs = station.connectors
        .filter((connector) => connector.tariffPerKwh !== null)
        .map((connector) => connector.connectorType + ' ₹' + connector.tariffPerKwh + '/kWh');
      if (tariffs.length)
        answer +=
          ' ' +
          say('Listed connector rates', 'दर्ज कनेक्टर दरें') +
          ' (' +
          source.sourceName +
          ', ' +
          source.fetchedAt +
          '): ' +
          tariffs.join(', ') +
          '. ' +
          say(
            'Confirm the current rate before charging.',
            'चार्ज करने से पहले मौजूदा दर की पुष्टि करें।'
          );
    }
  }
  return answer;
}

export async function answerTravelQuestion(
  request: AssistantQueryRequest,
  userId?: string
): Promise<AssistantQueryResponse> {
  const { language, query, stationId } = request;
  const say = (en: string, hi: string) => (language === 'hi' ? hi : en);
  const reply = (answer: string, tripLabel?: string): AssistantQueryResponse => ({
    answer,
    audioText: answer,
    actionType: 'NONE',
    ...(tripLabel ? { tripLabel } : {}),
  });
  const topic = topicFor(query);
  if (topic === 'other')
    return reply(
      say(
        'I can help with road trips, routes, charging stops and travel costs. What are you planning?',
        'मैं सड़क यात्रा, रास्ते, चार्जिंग और यात्रा खर्च में मदद कर सकता हूँ। आप कहाँ जाना चाहते हैं?'
      )
    );
  const trip =
    userId && request.tripId
      ? await loadTrip(request.tripId, userId, topic === 'reach' || topic === 'trip')
      : null;
  const select = userId
    ? say('Open the trip you mean in My trips.', 'मेरी यात्राएँ में वह यात्रा खोलें।')
    : say(
        'Sign in and open a trip to use its saved details.',
        'सहेजी गई जानकारी के लिए साइन इन करके यात्रा खोलें।'
      );
  let answer: string;
  if (topic === 'bay') answer = await bayAnswer(stationId, say);
  else if (topic === 'nearby') answer = await nearbyAnswer(request, say);
  else if (topic === 'reach') answer = reachAnswer(request, trip, say);
  else if (topic === 'cost') answer = await costAnswer(stationId, say);
  else if (topic === 'traffic') {
    answer = say(
      'Live traffic data is not connected. Check current conditions before departure.',
      'लाइव ट्रैफिक डेटा उपलब्ध नहीं है। निकलने से पहले सड़क की स्थिति देखें।'
    );
  } else if (topic === 'stops') {
    answer = say(
      'I have no verified food, restroom or safety report for this route. Open the route and confirm a stop with its operator.',
      'इस रास्ते के भोजन, शौचालय या सुरक्षा की सत्यापित रिपोर्ट उपलब्ध नहीं है। रुकने से पहले स्थल से पुष्टि करें।'
    );
  } else if (trip) {
    answer = trip.plan
      ? say('Routed distance', 'मार्ग की दूरी') +
        ': ' +
        trip.plan.totalDistanceKm +
        ' km · ' +
        say('estimated driving time', 'अनुमानित ड्राइव समय') +
        ': ' +
        trip.plan.totalDurationMinutes +
        ' min.'
      : say(
          'Routed distance is unknown. Generate the itinerary from the trip page.',
          'मार्ग की दूरी अज्ञात है। यात्रा पृष्ठ से यात्रा कार्यक्रम बनाएं।'
        );
    if (trip.vehicle)
      answer +=
        ' ' +
        say('Saved vehicle', 'सहेजा वाहन') +
        ': ' +
        trip.vehicle.make +
        ' ' +
        trip.vehicle.model +
        '.';
  } else {
    answer = say(
      'Choose your starting point, destination and vehicle in the route planner.',
      'योजना में शुरुआत, गंतव्य और वाहन चुनें।'
    );
  }
  if (trip)
    answer =
      trip.label +
      ' · ' +
      say('Trip record', 'यात्रा रिकॉर्ड') +
      ' ' +
      trip.recordedAt +
      '\n' +
      answer;
  else if (topic === 'trip' || topic === 'reach' || topic === 'cost') answer += ' ' + select;
  if (topic === 'bay' || topic === 'reach' || topic === 'cost')
    answer += ' ' + (await travelGuidance(topic, language));
  return reply(answer, trip?.label);
}
