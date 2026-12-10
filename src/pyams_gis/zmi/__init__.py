#
# Copyright (c) 2015-2024 Thierry Florac <tflorac AT ulthar.net>
# All Rights Reserved.
#
# This software is subject to the provisions of the Zope Public License,
# Version 2.1 (ZPL).  A copy of the ZPL should accompany this distribution.
# THIS SOFTWARE IS PROVIDED "AS IS" AND ANY AND ALL EXPRESS OR IMPLIED
# WARRANTIES ARE DISCLAIMED, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
# WARRANTIES OF TITLE, MERCHANTABILITY, AGAINST INFRINGEMENT, AND FITNESS
# FOR A PARTICULAR PURPOSE.
#

"""PyAMS_gis.zmi module

This module defines main maps manager layers view.
"""

import os

from fanstatic.core import Library
from pyramid.decorator import reify
from pyramid.view import view_config
from zope.interface import Interface, implementer

import pyams_gis
from myams_js import build_resource
from myams_js.component import BaseComponentRegistration
from myams_js.interfaces import IComponentRegistration
from myams_js.ui import FieldMapping, get_icon_name, ui_config
from pyams_gis.interfaces import MANAGE_MAPS_PERMISSION
from pyams_gis.interfaces.utility import IMapManager
from pyams_gis.zmi.interfaces import IMapManagerLayersTable, IMapManagerLayersView, IMapManagerMenu
from pyams_layer.interfaces import IPyAMSLayer
from pyams_pagelet.pagelet import pagelet_config
from pyams_site.interfaces import ISiteRoot
from pyams_table.interfaces import IColumn, IValues
from pyams_utils.adapter import ContextRequestViewAdapter, adapter_config
from pyams_utils.factory import factory_config
from pyams_utils.registry import get_utility, query_utility, utility_config
from pyams_utils.url import absolute_url
from pyams_viewlet.manager import viewletmanager_config
from pyams_viewlet.viewlet import viewlet_config
from pyams_zmi.helper.container import delete_container_element
from pyams_zmi.interfaces import IAdminLayer
from pyams_zmi.interfaces.table import ITableElementEditor
from pyams_zmi.interfaces.viewlet import IControlPanelMenu
from pyams_zmi.table import IconColumn, NameColumn, Table, TableAdminView, TableElementEditor, TrashColumn
from pyams_zmi.zmi.viewlet.menu import NavigationMenuItem

__docformat__ = 'restructuredtext'

from pyams_gis import _


pkg_dir = os.path.normpath(os.path.join(pyams_gis.__file__, '..', 'zmi', 'resources'))

library = Library('pyams_gis_zmi', pkg_dir)


# The development build (`dev/`) is only installed by the `pyams_gis[dev]` extra:
# without it, the production build is used in every mode.
pyams_gis_extension = build_resource('dev/remoteEntry.js',
                                     minified='prod/remoteEntry.js',
                                     library=library)


@utility_config(name='pyams_gis',
                provides=IComponentRegistration)
class PyAMSGisComponentsRegistration(BaseComponentRegistration):
    """PyAMS GIS components registration"""

    name = '@pyams/gis'

    resource = pyams_gis_extension
    components = {
        './MapView': 'pyams_gis.map',
        './GeoPointField': 'form.geo-point',
        './GeoAreaField': 'form.geo-area'
    }


@adapter_config(required=(IMapManager, IAdminLayer, Interface),
                provides=ITableElementEditor)
class MapManagerTableElementEditor(TableElementEditor):
    """Maps manager table element editor"""
    
    view_name = 'admin#map-layers.html'
    modal_target = False
    
    def __new__(cls, context, request, view):
        if not request.has_permission(MANAGE_MAPS_PERMISSION, context=context):
            return None
        return TableElementEditor.__new__(cls)
    
    
@ui_config(mappings={
               'icon_class': FieldMapping('icon',
                                          converter=get_icon_name),
               'label': FieldMapping('label',
                                     converter=lambda value, _, request: request.localizer.translate(value)),
               'request': FieldMapping({
                   'action.type': 'redirect',
                   'action.target': lambda _, menu: menu.get_href()
               })
           })
@viewlet_config(name='maps.menu',
                context=ISiteRoot, layer=IAdminLayer,
                manager=IControlPanelMenu, weight=60,
                permission=MANAGE_MAPS_PERMISSION)
class MapManagerMenu(NavigationMenuItem):
    """Maps manager menu"""
    
    label = _("map-manager-menu", default="Maps manager")
    icon_class = 'fas fa-map-location-dot'
    
    def __new__(cls, context, request, view, manager):
        manager = query_utility(IMapManager)
        if (manager is None) or not manager.show_home_menu:
            return None
        return NavigationMenuItem.__new__(cls)
    
    def get_href(self):
        """Menu URL getter"""
        manager = get_utility(IMapManager)
        return absolute_url(manager, self.request, 'admin')


@viewletmanager_config(name='map-layers.menu',
                       context=IMapManager, layer=IAdminLayer,
                       manager=IControlPanelMenu, weight=60,
                       permission=MANAGE_MAPS_PERMISSION,
                       provides=IMapManagerMenu)
class MapManagerLayersMenu(NavigationMenuItem):
    """Maps manager layers menu"""
    
    label = _("Maps manager")
    icon_class = 'fas fa-map-location'
    
    href = '#map-layers.html'


@pagelet_config(name='map-layers.html',
                context=IMapManager, layer=IPyAMSLayer,
                permission=MANAGE_MAPS_PERMISSION)
@implementer(IMapManagerLayersView)
class MapManagerLayersView(TableAdminView):
    """Map manager layers view"""

    title = _("Maps manager layers")
    table_class = IMapManagerLayersTable
    table_label = _("List of maps layers")

    @property
    def back_url(self):
        """Form back URL getter"""
        return absolute_url(self.request.root, self.request, 'admin#utilities.html')

    back_url_target = None


@factory_config(IMapManagerLayersTable)
class MapManagerLayersTable(Table):
    """Maps manager layers table"""

    sort_on = 1
    display_if_empty = True
    
    @reify
    def data_attributes(self):
        attributes = super().data_attributes
        manager = get_utility(IMapManager)
        attributes['table'].update({
            'data-ams-location': absolute_url(manager, self.request)
        })
        return attributes


@adapter_config(required=(IMapManager, IAdminLayer, IMapManagerLayersTable),
                provides=IValues)
class MapManagerLayersValues(ContextRequestViewAdapter):
    """Maps manager layers table values"""

    @property
    def values(self):
        """Maps manager layers table values getter"""
        yield from self.context.values()


@adapter_config(name='icon',
                required=(IMapManager, IAdminLayer, IMapManagerLayersTable),
                provides=IColumn)
class MapManagerLayersIconColumn(IconColumn):
    """Maps manager layers icon column"""

    weight = 1

    def get_icon_class(self, item):
        """Icon class getter"""
        return item.layer_icon

    def get_icon_hint(self, item):
        """Icon hint getter"""
        translate = self.request.localizer.translate
        return translate(item.layer_type)


@adapter_config(name='name',
                required=(IMapManager, IAdminLayer, IMapManagerLayersTable),
                provides=IColumn)
class MapManagerLayersNameColumn(NameColumn):
    """Maps manager layers name column"""


@adapter_config(name='trash',
                required=(IMapManager, IAdminLayer, IMapManagerLayersTable),
                provides=IColumn)
class MapManagerLayersTrashColumn(TrashColumn):
    """Maps manager layers trash column"""

    permission = MANAGE_MAPS_PERMISSION


@view_config(name='delete-element.json',
             context=IMapManager,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_MAPS_PERMISSION,
             renderer='json')
def delete_map_layer(request):
    """Delete map layer"""
    return delete_container_element(request,
                                    container_factory=IMapManager,
                                    table_factory=IMapManagerLayersTable,
                                    parent_intf=IMapManager)
