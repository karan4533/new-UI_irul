import { useEffect, useState } from 'react'
import { isLiveApiEnabled } from '../../services/api/tokenStore'
import {
    listTransportDrivers,
    listTransportRoutes,
    listTransportVehicles,
} from '../../services/api/transportApiService'

/**
 * Live bus / route / driver registry (Transport Manager's data) for the Camera Room bus pages.
 * Demo mode returns empty lists so the legacy demo defaults keep working.
 */
export default function useBusDirectory() {
    const live = isLiveApiEnabled()
    const [state, setState] = useState({ vehicles: [], routes: [], drivers: [], loaded: false, error: '' })

    useEffect(() => {
        if (!live) return undefined
        let cancelled = false
        Promise.all([listTransportVehicles(), listTransportRoutes(), listTransportDrivers()]).then(
            ([vehicles, routes, drivers]) => {
                if (cancelled) return
                setState({
                    vehicles: vehicles.data || [],
                    routes: routes.data || [],
                    drivers: drivers.data || [],
                    loaded: true,
                    error: [vehicles, routes, drivers].find((r) => !r.success)?.error || '',
                })
            },
        )
        return () => {
            cancelled = true
        }
    }, [live])

    const busOptions = [...new Set(state.vehicles.map((v) => v.vehicleNumber).filter(Boolean))]
    const routeOptions = [...new Set(state.routes.map((r) => r.routeName || r.id).filter(Boolean))]
    const driverOptions = [...new Set(state.drivers.map((d) => d.name).filter(Boolean))]

    /** Suggest route/driver for a bus number from the transport registry. */
    const suggestForBus = (busNo) => {
        const route = state.routes.find((r) => r.vehicleNumber && r.vehicleNumber === busNo)
        const vehicle = state.vehicles.find((v) => v.vehicleNumber === busNo)
        return {
            routeNo: route ? route.routeName || route.id : '',
            driverName: route?.driverName || vehicle?.driverName || '',
        }
    }

    return { live, ...state, busOptions, routeOptions, driverOptions, suggestForBus }
}
