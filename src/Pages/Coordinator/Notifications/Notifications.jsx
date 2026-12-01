import React, { useMemo } from 'react'
import StaffNotificationsPage from '../../../Common/Notifications/StaffNotificationsPage'
import { getNotifications, NOTIFICATION_TYPES, typeBadgeColor } from './notificationsData'

// Live: the campus notification feed (/api/v1/notifications). Demo: the local notice board.
const Notifications = () => {
    const fallback = useMemo(() => getNotifications(), [])
    return (
        <StaffNotificationsPage
            title='Coordinator notifications'
            fallback={fallback}
            notificationTypes={NOTIFICATION_TYPES}
            typeBadgeColor={typeBadgeColor}
        />
    )
}

export default Notifications
