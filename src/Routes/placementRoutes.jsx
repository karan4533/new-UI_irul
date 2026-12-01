import React from 'react'
import { Route } from 'react-router-dom'
import PendingPlacementList from '../Pages/Coordinator/StudentPlacement/PendingPlacementList'
import PlaceStudent from '../Pages/Coordinator/StudentPlacement/PlaceStudent'
import PromoteStudents from '../Pages/Coordinator/StudentPlacement/PromoteStudents'

/** Placement and promotion. The person who places is final — there is no approval step. */
export function PlacementRoutes({
    basePath,
    title = 'Section assignment',
    subtitle = 'Assign an enrolled student to a section. Roll number is assigned automatically.',
}) {
    return (
        <>
            <Route
                path={basePath}
                element={<PendingPlacementList basePath={basePath} title={title} subtitle={subtitle} />}
            />
            <Route path={`${basePath}/place/:id`} element={<PlaceStudent basePath={basePath} />} />
            <Route path={`${basePath}/promote`} element={<PromoteStudents basePath={basePath} />} />
        </>
    )
}
