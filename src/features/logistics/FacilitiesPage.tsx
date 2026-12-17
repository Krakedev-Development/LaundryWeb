import '../../shared/ui/operations/operations.css';
import { Dialog } from '../../shared/ui/Dialog';
import { FacilityPinPreview } from './zones/FacilityPinPreview';
import { getZonesCenter } from '../../components/maps/mapboxGeo';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ZonesPanel } from './zones/ZonesPanel';
import { useZones } from './zones/useZones';
import { facilityZoneId } from '../../entities/zone/model/zone.rules';
import { useApp } from '../../context/AppContext';
import { PageHeader } from '../../components/common/PageHeader';
import { MetricCard } from '../../components/common/MetricCard';
import { StaggerContainer, StaggerItem } from '../../components/ui/StaggerList';
import { btnPrimary } from '../../shared/ui/controls';
import { Facility } from '../../types';
import { storageService } from '../../services/storage';
import {
  createFacility as createFacilityApi,
  getFacilities,
  getZones,
  mapFacilityResponseToFacility,
  mapZoneResponseToZone,
  updateFacility as updateFacilityApi,
} from '../../services/api/geoApi';
import {
  ZONES_KEY,
  encodeZones,
  notifyZones,
} from '../../services/zones/zoneStorage';
import { zoneRepository } from '../../services/zones/zoneRepository';
import {
  Building2,
  Boxes,
  Truck,
  Plus,
  Edit2,
  CheckCircle2,
  Phone,
  User,
  MapPin,
} from 'lucide-react';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const FacilitiesPage: React.FC = () => {
  const { facilities, currentUser, showToast } = useApp();
  const isAdmin = currentUser.role === 'ADMIN';
  const { zones } = useZones();
  const [placing, setPlacing] = useState(false);
  const [zoneId, setZoneId] = useState<string>();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [zone, setZone] = useState('');
  const [capacityMaxKgDay, setCapacityMaxKgDay] = useState(0);
  const [phone, setPhone] = useState('');
  const [managerName, setManagerName] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'MAINTENANCE'>('ACTIVE');

  const [allowsCustomerPickup, setAllowsCustomerPickup] = useState(true);
  const [days, setDays] = useState([1, 2, 3, 4, 5, 6]);
  const [open, setOpen] = useState('08:00'),
    [close, setClose] = useState('18:00');
  const [lat, setLat] = useState(0),
    [lng, setLng] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [remoteZones, remoteFacilities] = await Promise.all([
          getZones(),
          getFacilities(),
        ]);
        if (!active) return;

        const existingZones = zoneRepository.list();
        const mappedZones = remoteZones.map((raw) =>
          mapZoneResponseToZone(
            raw,
            existingZones.find((z) => z.id === raw.id),
          ),
        );

        const existingFacilities = storageService.getOperationalFacilities();
        const mappedFacilities = remoteFacilities.map((raw) =>
          mapFacilityResponseToFacility(
            raw,
            mappedZones,
            existingFacilities.find((f) => f.id === raw.id),
          ),
        );

        // Link facilityId on zones where applicable
        const linkedZones = mappedZones.map((z) => {
          const matchingFacility = mappedFacilities.find(
            (f) => f.zoneId === z.id || f.id === z.facilityId,
          );
          return matchingFacility
            ? { ...z, facilityId: matchingFacility.id }
            : z;
        });

        localStorage.setItem(ZONES_KEY, encodeZones(linkedZones));
        notifyZones();
        storageService.saveFacilities(mappedFacilities);
      } catch {
        // Fallback to local persisted facilities & zones when offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // KPIs
  const totalFacilities = facilities.length;
  const totalCapacityKg = facilities.reduce(
    (acc, f) => acc + f.capacityMaxKgDay,
    0,
  );
  const currentTotalLoadKg = facilities.reduce(
    (acc, f) => acc + f.currentLoadKgDay,
    0,
  );
  const avgUtilization = Math.round(
    (currentTotalLoadKg / (totalCapacityKg || 1)) * 100,
  );

  const handleOpenCreate = () => {
    const defaultZone = zones[0];
    const [centerLng, centerLat] = defaultZone
      ? getZonesCenter([defaultZone])
      : [0, 0];

    setEditingFacility(null);
    setZoneId(defaultZone?.id);
    setAllowsCustomerPickup(true);
    setDays([1, 2, 3, 4, 5, 6]);
    setOpen('08:00');
    setClose('18:00');
    setLat(Number(centerLat.toFixed(6)));
    setLng(Number(centerLng.toFixed(6)));
    setName('');
    setCode('');
    setAddress('');
    setCity('');
    setZone(defaultZone?.name ?? '');
    setCapacityMaxKgDay(0);
    setPhone('');
    setManagerName('');
    setStatus('ACTIVE');
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (facility: Facility) => {
    setEditingFacility(facility);
    setZoneId(facilityZoneId(facility, zones));
    setAllowsCustomerPickup(facility.allowsCustomerPickup !== false);
    setDays(facility.operatingSchedule?.days ?? [1, 2, 3, 4, 5, 6]);
    setOpen(facility.operatingSchedule?.open ?? '08:00');
    setClose(facility.operatingSchedule?.close ?? '18:00');
    setLat(facility.coordinates.lat);
    setLng(facility.coordinates.lng);
    setName(facility.name);
    setCode(facility.code);
    setAddress(facility.address);
    setCity(facility.city);
    setZone(facility.zone);
    setCapacityMaxKgDay(facility.capacityMaxKgDay);
    setPhone(facility.phone);
    setManagerName(facility.managerName);
    setStatus(facility.status);
    setIsDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const resolvedZoneId =
      zoneId ||
      editingFacility?.zoneId ||
      facilityZoneId(
        {
          ...(editingFacility ?? ({} as Facility)),
          coordinates: { lat, lng },
        },
        zones,
      ) ||
      zones[0]?.id;

    // Solo zonas ya guardadas en el servidor tienen identificador definitivo.
    if (resolvedZoneId && !UUID.test(resolvedZoneId)) {
      showToast({
        type: 'error',
        title: 'No se pudo guardar la sede',
        message:
          'La zona aún no está guardada en el servidor. Guarda la zona y vuelve a intentarlo.',
      });
      return;
    }
    if (!Number.isInteger(capacityMaxKgDay) || capacityMaxKgDay < 1) {
      showToast({
        type: 'error',
        title: 'No se pudo guardar la sede',
        message: 'La capacidad diaria debe ser de al menos 1 kg.',
      });
      return;
    }

    const openingHoursPayload = {
      days,
      open,
      close,
      code: code.trim(),
      allowsCustomerPickup,
    };

    try {
      if (editingFacility) {
        const updatedRemote = await updateFacilityApi(editingFacility.id, {
          ...(resolvedZoneId ? { zoneId: resolvedZoneId } : {}),
          name: name.trim(),
          address: address.trim(),
          city: city.trim() || 'Guayaquil',
          taxId: code.trim() || undefined,
          phone: phone.trim() || undefined,
          managerName: managerName.trim() || undefined,
          openingHours: openingHoursPayload,
          latitude: lat,
          longitude: lng,
          dailyCapacity: capacityMaxKgDay,
          active: status === 'ACTIVE',
        });

        const mapped = mapFacilityResponseToFacility(updatedRemote, zones, {
          ...editingFacility,
          name,
          code,
          address,
          city,
          zone,
          zoneId: resolvedZoneId,
          capacityMaxKgDay,
          phone,
          managerName,
          status,
          allowsCustomerPickup,
          operatingSchedule: { days, open, close },
          coordinates: { lat, lng },
        });

        const nextFacilities = facilities.map((f) =>
          f.id === editingFacility.id || f.id === mapped.id ? mapped : f,
        );
        storageService.saveFacilities(nextFacilities);
        showToast({
          type: 'info',
          title: 'Sede actualizada',
          message: mapped.name,
        });
      } else {
        if (!resolvedZoneId) {
          throw new Error(
            'Debes seleccionar o crear una zona de cobertura para registrar la sede.',
          );
        }
        const createdRemote = await createFacilityApi({
          zoneId: resolvedZoneId,
          name: name.trim(),
          address: address.trim(),
          city: city.trim() || 'Guayaquil',
          taxId: code.trim() || undefined,
          phone: phone.trim() || undefined,
          managerName: managerName.trim() || undefined,
          openingHours: openingHoursPayload,
          latitude: lat,
          longitude: lng,
          dailyCapacity: capacityMaxKgDay,
        });

        const mapped = mapFacilityResponseToFacility(createdRemote, zones, {
          id: createdRemote.id,
          name,
          code,
          address,
          city,
          zone,
          zoneId: resolvedZoneId,
          capacityMaxKgDay,
          currentLoadKgDay: 0,
          activeOrders: 0,
          assignedDriversCount: 0,
          phone,
          managerName,
          status,
          acceptsCustomerDropoff: false,
          allowsCustomerPickup,
          operatingSchedule: { days, open, close },
          coordinates: { lat, lng },
        });

        storageService.saveFacilities([...facilities, mapped]);
        showToast({
          type: 'success',
          title: 'Sede operativa registrada',
          message: mapped.name,
        });
      }

      setIsDrawerOpen(false);
    } catch (error) {
      // Sin respaldo local: una sede que solo existe en el navegador desaparecería al
      // recargar. El formulario queda abierto para reintentar.
      showToast({
        type: 'error',
        title: 'No se pudo guardar la sede',
        message: error instanceof Error ? error.message : 'Revisa los datos.',
      });
    }
  };

  return (
    <div className="ops-ui space-y-8">
      <PageHeader
        title="Sedes Operativas y Plantas de Lavado"
        subtitle={
          isAdmin
            ? 'Gestión de hubs de procesamiento, capacidad instalada en kg/día y cobertura geográfica.'
            : 'Consulta de capacidad operativa y carga de sedes en tiempo real (Modo Supervisor).'
        }
        actions={
          isAdmin ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => setPlacing(true)}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Sede</span>
            </motion.button>
          ) : undefined
        }
      />

      {/* KPIs */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StaggerItem>
          <MetricCard
            title="Sedes Totales"
            value={totalFacilities}
            subtitle="Hubs en red activa"
            icon={<Building2 className="w-5 h-5 text-sky-600" />}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Capacidad Instalada"
            value={`${totalCapacityKg} kg/día`}
            subtitle="Máximo de procesamiento"
            variant="aqua"
            icon={<Boxes className="w-5 h-5 text-sky-600" />}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Carga Actual"
            value={`${currentTotalLoadKg} kg/día`}
            subtitle="Volumen en túneles"
            icon={<Truck className="w-4 h-4 text-emerald-600" />}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Ocupación Global"
            value={`${avgUtilization}%`}
            subtitle="Eficiencia de planta"
            variant={avgUtilization > 85 ? 'warning' : 'success'}
            icon={<CheckCircle2 className="w-4 h-4" />}
          />
        </StaggerItem>
      </StaggerContainer>

      <ZonesPanel
        facilities={facilities}
        editable={isAdmin}
        placing={placing}
        onPlacingChange={setPlacing}
        onPick={(selected, point, formattedAddress) => {
          handleOpenCreate();
          setZoneId(selected.id);
          setZone(selected.name);
          setLat(point.lat);
          setLng(point.lng);
          setAddress(formattedAddress ?? '');
        }}
      />

      {/* Facilities Cards Grid */}
      <StaggerContainer className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {facilities.map((fac) => {
          const loadPct = Math.round(
            (fac.currentLoadKgDay / fac.capacityMaxKgDay) * 100,
          );
          return (
            <StaggerItem key={fac.id}>
            <div
              className="fintech-card fintech-card-interactive h-full p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold text-primary bg-primary-soft px-2.5 py-0.5 rounded-full border border-primary/15">
                    {fac.code}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      fac.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {fac.status === 'ACTIVE' ? 'Operativa' : 'Mantenimiento'}
                  </span>
                </div>

                <h3 className="font-bold text-base text-slate-900">
                  {fac.name}
                </h3>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{fac.address}</span>
                </p>
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  Zona:{' '}
                  {zones.find((zone) => zone.id === facilityZoneId(fac, zones))
                    ?.name ?? fac.zone}
                </p>

                <p className="text-xs text-slate-600 mt-2">
                  {fac.allowsCustomerPickup
                    ? 'Retiro habilitado'
                    : 'Sin retiro directo'}
                </p>
                {fac.operatingSchedule && (
                  <p className="text-xs text-slate-500">
                    {fac.operatingSchedule.open}–{fac.operatingSchedule.close} ·{' '}
                    {fac.operatingSchedule.days
                      .map(
                        (day) =>
                          ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][
                            day
                          ],
                      )
                      .join(', ')}
                  </p>
                )}
                {/* Capacity Bar */}
                <div className="mt-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs space-y-1.5">
                  <div className="flex justify-between font-mono">
                    <span className="text-slate-500">Carga del día:</span>
                    <strong className="text-slate-800">
                      {fac.currentLoadKgDay} / {fac.capacityMaxKgDay} kg
                    </strong>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        loadPct >= 85 ? 'bg-rose-500' : 'bg-sky-600'
                      }`}
                      style={{ width: `${loadPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                    <span>{fac.activeOrders} órdenes en proceso</span>
                    <span className="font-bold text-slate-700">
                      {loadPct}% utilizado
                    </span>
                  </div>
                </div>

                {/* Contact and Manager */}
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Jefe de Planta: <strong>{fac.managerName}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{fac.phone}</span>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={() => handleOpenEdit(fac)}
                    className="text-xs font-bold text-primary hover:text-primary-hover flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar Sede</span>
                  </button>
                </div>
              )}
            </div>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* Drawer Crear / Editar Sede */}
      {isAdmin && isDrawerOpen && (
        <Dialog
          title={editingFacility ? 'Editar sede' : 'Registrar Nueva Sede'}
          onClose={() => setIsDrawerOpen(false)}
        >
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <FacilityPinPreview
              zones={zones}
              zoneId={zoneId}
              point={{ lat, lng }}
              onMove={(point) => {
                setLat(point.lat);
                setLng(point.lng);
              }}
            />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nombre de la Sede *
              </label>
              <input
                type="text"
                required
                aria-label="Nombre de la sede"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Sede Central Norte - Clean Hub"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Código Identificador *
                </label>
                <input
                  type="text"
                  required
                  aria-label="Codigo de la sede"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="HUB-01"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Capacidad Máx (kg/día)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step={1}
                  aria-label="Capacidad diaria de la sede"
                  value={capacityMaxKgDay || ''}
                  onChange={(e) =>
                    setCapacityMaxKgDay(parseInt(e.target.value) || 0)
                  }
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Dirección completa
              </label>
              <input
                type="text"
                required
                aria-label="Direccion de la sede"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <label className="block font-semibold text-slate-700">
              Ciudad
              <input
                aria-label="Ciudad de la sede"
                required
                value={city}
                onChange={(event) => setCity(event.target.value)}
                className="mt-1 w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Zona de Cobertura
                </label>
                <input
                  type="text"
                  value={zone}
                  readOnly={!!zoneId}
                  onChange={(e) => setZone(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Estado
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
                >
                  <option value="ACTIVE">Activa / Operando</option>
                  <option value="MAINTENANCE">En Mantenimiento</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jefe de Planta
                </label>
                <input
                  type="text"
                  aria-label="Responsable de la sede"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Teléfono Directo
                </label>
                <input
                  type="text"
                  aria-label="Telefono de la sede"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <fieldset className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <legend className="font-bold">Recepción y horarios</legend>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={allowsCustomerPickup}
                  onChange={(e) => setAllowsCustomerPickup(e.target.checked)}
                />
                Permite retiro del cliente
              </label>
              <div className="flex flex-wrap gap-3">
                {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(
                  (name, index) => (
                    <label key={name} className="flex gap-1">
                      <input
                        type="checkbox"
                        checked={days.includes(index)}
                        onChange={(e) =>
                          setDays(
                            e.target.checked
                              ? [...days, index]
                              : days.filter((d) => d !== index),
                          )
                        }
                      />
                      {name}
                    </label>
                  ),
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Apertura
                  <input
                    aria-label="Apertura"
                    type="time"
                    required
                    value={open}
                    onChange={(e) => setOpen(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </label>
                <label>
                  Cierre
                  <input
                    aria-label="Cierre"
                    type="time"
                    required
                    value={close}
                    onChange={(e) => setClose(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Latitud
                  <input
                    aria-label="Latitud de la sede"
                    type="number"
                    step="any"
                    required
                    value={lat}
                    onChange={(e) => setLat(Number(e.target.value))}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </label>
                <label>
                  Longitud
                  <input
                    aria-label="Longitud de la sede"
                    type="number"
                    step="any"
                    required
                    value={lng}
                    onChange={(e) => setLng(Number(e.target.value))}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
              <p className="text-slate-500">
                Las franjas se configuran dentro de estos horarios. La cobertura
                depende de las zonas autorizadas del módulo geográfico.
              </p>
            </fieldset>
            <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-sheen px-5 py-2.5 bg-gradient-to-b from-primary-bright to-primary hover:from-sky-600 hover:to-primary-hover text-white font-bold rounded-full shadow-xs transition-colors cursor-pointer"
              >
                {editingFacility ? 'Guardar Cambios' : 'Registrar Sede'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
};
