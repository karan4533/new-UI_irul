import React, { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import NotificationsListView from '../../../Common/Notifications/NotificationsListView'
import { getNotifications, NOTIFICATION_TYPES, typeBadgeColor } from './notificationsData'
import { useAcademicsLiveCollection } from '../../../services/api/useAcademicsLiveCollection'
import AcademicsLiveNotice from '../Components/AcademicsLiveNotice'

const Notifications = () => {
    const location = useLocation()
    const { live, loading, error, version: liveVersion } = useAcademicsLiveCollection('coordinator-notifications', location.key)
    const [records, setRecords] = useState(() => getNotifications())

    useEffect(() => {
        setRecords(getNotifications())
    }, [location.pathname, liveVersion])

    const notifications = useMemo(
        () => records.map((record) => ({
            ...record,
            isRead: record.isRead ?? true,
        })),
        [records],
    )

    return (
        <>
            <AcademicsLiveNotice live={live} loading={loading} error={error} label='Notifications' endpoint='GET /api/v1/academics/coordinator-notifications' />
            <NotificationsListView
                notifications={notifications}
                notificationTypes={NOTIFICATION_TYPES}
                typeBadgeColor={typeBadgeColor}
            />
        </>
    )
}

export default Notifications
